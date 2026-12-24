// The last steps before the file is replaced: the published form, and the checks on it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';
import { SANITY } from '../../scripts/lib/config.mjs';
import { deserialize, serialize, toPublic } from '../../scripts/lib/serialize.mjs';
import { findRecordProblems, findSanityProblems } from '../../scripts/lib/validate.mjs';
import { tornadoRecord } from './helpers/fixtures.mjs';
import { createWorld } from './helpers/world.mjs';

const LINE_SEPARATOR = String.fromCharCode(0x2028);
const PARAGRAPH_SEPARATOR = String.fromCharCode(0x2029);
const HOSTILE = `</script><script>alert(1)</script><!-- ${LINE_SEPARATOR}${PARAGRAPH_SEPARATOR} "quoted" \\ end`;

const placed = (changes) => ({ ...tornadoRecord(), counties: ['05001'], cities: ['0500001'], ...changes });

function dataset({ tornadoes = [placed()], remark = 'Seen.' } = {}) {
  const { counties, places } = createWorld([{ geoid: '0500001', name: 'On', south: 34.09, west: -93.88 }]);
  return {
    generatedAt: '2026-12-23T12:00:00Z', window: { startYear: 1977, endYear: 2026, start: '1977-01-01', end: '2026-12-23' },
    sources: [{ id: 'spc', name: 'SPC', url: 'https://data.example/', retrieved: '2026-12-23', coverage: 'All' }],
    tornadoes, counties, places,
    lastNight: {
      nightOf: '2026-12-22', windowStart: '2026-12-22T18:00:00Z', windowEnd: '2026-12-23T18:00:00Z',
      checkedAt: '2026-12-23T12:00:00Z', confirmedTornadoes: 0, warnings: [],
      reports: [{ time: '2026-12-23T05:38:00Z', type: 'TORNADO', place: 'On', county: 'First', lat: 34.1, lon: -93.9, remark }],
    },
  };
}

// --- The file format ------------------------------------------------------------

test('hostile text cannot end the script or the line it stands in, and reads back unchanged', () => {
  const published = toPublic(dataset({ tornadoes: [placed({ notes: [HOSTILE] })], remark: HOSTILE }));
  const text = serialize(published);
  assert.doesNotMatch(text, /</, 'no tag or comment can begin');
  assert.ok(!text.includes(LINE_SEPARATOR) && !text.includes(PARAGRAPH_SEPARATOR));
  const back = deserialize(text);
  assert.equal(back.tornadoes[0].notes[0], HOSTILE);
  assert.equal(back.lastNight.reports[0].remark, HOSTILE);
});

test('the file is one assignment that runs and equals the dataset', () => {
  const published = toPublic(dataset());
  const context = createContext({});
  runInContext(serialize(published), context);
  assert.deepEqual(JSON.parse(JSON.stringify(context.TORNADO_DATA)), JSON.parse(JSON.stringify(published)));
  assert.deepEqual(deserialize(serialize(published)), JSON.parse(JSON.stringify(published)));
  assert.throws(() => deserialize('alert(1);\n'), /Not a tornado data file/);
});

test('the same data always gives the same bytes, one tornado to a line', () => {
  const tornadoes = [placed(), placed({ id: 'spc-20260307-2' }), placed({ id: 'spc-20260307-3' })];
  const text = serialize(toPublic(dataset({ tornadoes })));
  assert.equal(serialize(toPublic(dataset({ tornadoes: structuredClone(tornadoes) }))), text);
  const reordered = tornadoes.map((tornado) => Object.fromEntries(Object.entries(tornado).reverse()));
  assert.equal(serialize(toPublic(dataset({ tornadoes: reordered }))), text, 'the order of keys in memory must not matter');
  assert.equal(text.split('\n').filter((line) => line.startsWith('{"id":"spc-2026')).length, 3);
  assert.ok(text.endsWith('};\n') && !text.includes('\r'));
});

test('build-only fields are not published, and Arkansas figures only for multi-state tornadoes', () => {
  const [plain, crossing, unsplit] = toPublic(dataset({ tornadoes: [
    placed({ countyRows: ['x'], notes: [] }), placed({ multiState: true, ar: { ef: 1, inj: 0, fat: 0, lenMi: 1, widYd: null } }),
    placed({ multiState: true, ar: null, locationConflict: true, notes: ['Why.'] }),
  ] })).tornadoes;
  for (const field of ['epoch', 'sourceId', 'officialCounties', 'countyRows', 'ar', 'notes', 'locationConflict']) {
    assert.equal(field in plain, false, field);
  }
  assert.deepEqual([plain.year, plain.month, plain.point], [2026, 3, false]);
  assert.equal(crossing.ar.ef, 1);
  assert.deepEqual([unsplit.ar, unsplit.locationConflict, unsplit.notes], [null, true, ['Why.']]);
  assert.equal(toPublic(dataset({ tornadoes: [placed({ path: [[34, -93]] })] })).tornadoes[0].point, true);
});

// --- Checks on single records ----------------------------------------------------

test('a sound record passes, and each contradiction is caught by name', () => {
  const problems = (changes) => findRecordProblems(toPublic(dataset({ tornadoes: [placed(changes)] })));
  assert.deepEqual(problems({}), []);
  const cases = {
    'malformed id': { id: 'spc-1<b>' },
    'figures out of range': { inj: -1 },
    'path outside the region': { path: [[34.1, -93.9], [34.1, 93.9]] },
    'no county': { counties: [] },
    'repeated or unsorted': { counties: ['05003', '05001'] },
    'unknown start state': { startState: 'KS', multiState: true, ar: null },
    'contradicts multiState': { startState: 'OK' },
    'unreliable location': { locationConflict: true, notes: ['Why.'] },
    'without a note': { locationConflict: true, cities: [] },
  };
  for (const [text, changes] of Object.entries(cases)) {
    assert.ok(problems(changes).some((problem) => problem.includes(text)), text);
  }
  assert.match(problems({ id: 'dat-1' })[0], /malformed id/, 'the id must match the source');
  assert.match(problems({ multiState: true, ar: { ef: 9, inj: 0, fat: 0, lenMi: 1, widYd: null } })[0], /out of range/);
  assert.match(problems({ cities: ['0500001', '0500001'] })[0], /repeated/);
});

// --- Checks on the whole ------------------------------------------------------------

const FULL = { spc: SANITY.spcRows, ncei: SANITY.nceiRows, surveys: SANITY.surveyLines, stormReports: SANITY.stormReports };

/** `counts` tornadoes per source, and enough of everything else. */
function build({ spc = SANITY.tornadoes, ncei = 0, dat = 0, geom = 'survey', counties = 75, places = SANITY.places, pop = 1 } = {}) {
  const list = (source, length) => Array.from({ length }, (_, index) => ({ id: `${source}-${index}`, source, geom }));
  return {
    tornadoes: [...list('spc', spc), ...list('ncei', ncei), ...list('dat', dat)],
    counties: Array(counties).fill({}), places: Array(places).fill({ pop }),
  };
}
const sanity = (current, { sourceRows = {}, reportEntries = [], previous = null } = {}) => findSanityProblems({
  dataset: current, sourceRows: { ...FULL, ...sourceRows }, reportEntries, previous });

test('full sources pass', () => {
  assert.deepEqual(sanity(build()), []);
  assert.deepEqual(sanity(build(), { previous: build() }), []);
});

test('each empty or shrunken source is noticed on its own', () => {
  for (const source of Object.keys(FULL)) {
    assert.equal(sanity(build(), { sourceRows: { [source]: 0 } }).length, 1, `${source} empty`);
    assert.equal(sanity(build(), { sourceRows: { [source]: FULL[source] - 1 } }).length, 1, `${source} short`);
  }
  assert.equal(sanity(build({ counties: 74 })).length, 1);
  assert.equal(sanity(build({ counties: 76 })).length, 1);
  assert.equal(sanity(build({ places: SANITY.places - 1 })).length, 1);
  assert.equal(sanity(build({ pop: null })).length, 1);
  assert.equal(sanity(build({ spc: SANITY.tornadoes - 1 })).length, 1);
});

test('the limits are close to what the sources hold today, so a half-empty file cannot pass', () => {
  assert.ok(SANITY.spcRows >= 70_000 && SANITY.tornadoes >= 1_600 && SANITY.places >= 490);
  assert.ok(SANITY.nceiRows >= 10_000 && SANITY.surveyLines >= 700 && SANITY.stormReports >= 1_000);
  assert.equal(SANITY.counties, 75);
});

test('tornadoes lost since the last good file are noticed, whichever source lost them', () => {
  const previous = build({ spc: 1_650, ncei: 20, dat: 7 });
  const lost = (changes) => sanity(build({ spc: 1_650, ncei: 20, dat: 7, ...changes }), { previous }).join('; ');
  assert.equal(lost({}), '');
  assert.match(lost({ spc: 1_620 }), /spc: 1620 tornadoes, down from 1650/);
  assert.match(lost({ dat: 6 }), /currentYear: 26 tornadoes, down from 27/);
  assert.match(lost({ ncei: 0 }), /currentYear/);
  assert.match(lost({ geom: 'line' }), /surveyed: 0 tornadoes, down from 1677/);
  assert.equal(lost({ ncei: 25, dat: 2 }), '', 'a tornado may move from a survey to NCEI when the office files');
});

// --- Losses are counted year by year, also when the 50-year window moves on -----------------

/** A file for the 50 years up to `endYear`: 40 SPC tornadoes a year, 26 preliminary ones in the last. */
function yearly(endYear, changes = {}) {
  const startYear = endYear - 49;
  const list = (year, { spc = 0, ncei = 0, dat = 0, surveyed = 0 }) => (
    Object.entries({ spc, ncei, dat }).flatMap(([source, length]) => Array.from({ length }, () => source))
      .map((source, index) => ({
        id: `${source}-${year}-${index}`, source, date: `${year}-04-27`, year, geom: index < surveyed ? 'survey' : 'line',
      })));
  const years = Array.from({ length: 50 }, (_, index) => startYear + index);
  const usual = (year) => (year === endYear ? { ncei: 20, dat: 6, surveyed: 20 } : { spc: 40, surveyed: year >= 2016 ? 20 : 0 });
  return {
    ...build(), window: { start: `${startYear}-01-01`, startYear, endYear, end: `${endYear}-12-23` },
    tornadoes: years.flatMap((year) => list(year, { ...usual(year), ...changes[year] })),
  };
}
const losses = (current, previous = yearly(2026)) => sanity(current, { previous });
const LIMITS = SANITY.maxLost;

test('the loss limits are exactly the reviewed ones, so none stays raised after a removal', () => {
  assert.deepEqual(LIMITS, {
    spc: 5, currentYear: 0, surveyed: 0, detailedPaths: 0, movedYear: 5, movedYearSurveyed: 5,
  });
});

test('a year SPC lists fewer tornadoes for is noticed, once more are gone than corrections explain', () => {
  assert.deepEqual(losses(yearly(2026)), []);
  assert.deepEqual(losses(yearly(2026, { 1995: { spc: 40 - LIMITS.spc } })), []);
  assert.equal(losses(yearly(2026, { 1995: { spc: 39 - LIMITS.spc } })).length, 1);
});

test('tornadoes gained in one year do not hide those lost in another', () => {
  assert.equal(losses(yearly(2026, { 1995: { spc: 20 }, 1999: { spc: 80 } })).length, 1);
  assert.equal(losses(yearly(2026, { 1995: { spc: 0 }, 1999: { spc: 80 } })).length, 1, 'a year that is gone altogether');
  assert.equal(losses(yearly(2026, { 2016: { surveyed: 19 }, 2017: { surveyed: 30 } })).length, 1, 'survey lines');
});

test('small losses in several years add up', () => {
  const each = Math.ceil((LIMITS.spc + 1) / 2);
  assert.equal(losses(yearly(2026, { 1995: { spc: 40 - each }, 1999: { spc: 40 - each } })).length, 1);
});

test('when the window moves on, the year that leaves it is not a loss', () => {
  // 1977 drops out, SPC takes over 2026, and 2027 begins with a few preliminary tornadoes.
  assert.deepEqual(losses(yearly(2027, { 2026: { spc: 26, surveyed: 20 }, 2027: { ncei: 3, dat: 1, surveyed: 2 } })), []);
});

test('when the window moves on, SPC may list a few tornadoes fewer for the year it takes over, not many', () => {
  const taken = (spc, surveyed) => losses(yearly(2027, { 2026: { spc, surveyed } }));
  assert.deepEqual(taken(26 - LIMITS.movedYear, 20 - LIMITS.movedYearSurveyed), []);
  assert.deepEqual(taken(60, 20), []);
  assert.equal(taken(25 - LIMITS.movedYear, 20).length, 1);
  assert.equal(taken(26, 19 - LIMITS.movedYearSurveyed).length, 1);
  assert.ok(taken(0, 0).length > 0, 'the year has vanished');
});

test('when the window moves on, a loss in any year that stays is still noticed', () => {
  const moved = { 2026: { spc: 26, surveyed: 20 } };
  assert.equal(losses(yearly(2027, { ...moved, 1995: { spc: 30 } })).length, 1);
  assert.equal(losses(yearly(2027, { ...moved, 1978: { spc: 0 } })).length, 1, 'the new first year');
  assert.equal(losses(yearly(2027, { ...moved, 2020: { surveyed: 19 } })).length, 1, 'a survey line');
});

test('the first year is protected like any other while the window stays', () => {
  assert.equal(losses(yearly(2026, { 1977: { spc: 0 } })).length, 1);
});

test('the current year may not lose any tornado, whatever other years gain', () => {
  assert.equal(losses(yearly(2026, { 2026: { ncei: 19 }, 1999: { spc: 80 } })).length, 1);
  assert.deepEqual(losses(yearly(2026, { 2026: { ncei: 25, dat: 1 } })), [], 'filed with NCEI after the survey');
});

// --- A path must not quietly become a straight line ------------------------------------------

const COUNTY_POINTS = [[34.1, -93.9], [34.2, -93.8], [34.3, -93.7], [34.4, -93.6]];

/** The same file with `counts[year]` of that year's straight lines drawn through county points instead. */
function throughCounties(file, counts) {
  const left = { ...counts };
  const tornadoes = file.tornadoes.map((tornado) => {
    if (tornado.geom !== 'line' || !(left[tornado.year] > 0)) return tornado;
    left[tornado.year] -= 1;
    return { ...tornado, geom: 'segments', path: COUNTY_POINTS };
  });
  return { ...file, tornadoes };
}
const DETAILED = SANITY.maxLost.detailedPaths;

test('paths through county points that become straight lines are noticed, once there are too many', () => {
  const previous = throughCounties(yearly(2026), { 1995: 20, 1999: 20 });
  const now = (counts) => losses(throughCounties(yearly(2026), counts), previous);
  assert.deepEqual(now({ 1995: 20, 1999: 20 }), []);
  assert.deepEqual(now({ 1995: 20 - DETAILED, 1999: 20 }), []);
  assert.equal(now({ 1995: 19 - DETAILED, 1999: 20 }).length, 1);
  assert.equal(now({ 1995: 19 - DETAILED, 1999: 40 }).length, 1, 'a gain in another year hides nothing');
  assert.equal(now({ 1995: 20 - DETAILED, 1999: 19 }).length, 1, 'small losses add up');
  assert.match(now({})[0], /^detailedPaths: 220 tornadoes, down from 260 .* 40 lost counted by year/);
});

test('a path through county points that gets a survey line is not a loss', () => {
  const previous = throughCounties(yearly(2026), { 1999: 20 });
  assert.deepEqual(losses(yearly(2026, { 1999: { surveyed: 20 } }), previous), []);
});

test('when the window moves on, paths through county points are lost only in the years that stay', () => {
  const taken = { 2026: { spc: 26, surveyed: 20 } };
  const previous = throughCounties(yearly(2026), { 1977: 20, 1978: 20 });
  assert.deepEqual(losses(throughCounties(yearly(2027, taken), { 1978: 20 }), previous), []);
  assert.equal(losses(throughCounties(yearly(2027, taken), { 1978: 19 - DETAILED }), previous).length, 1);
});

test('in the year SPC takes over, too many paths through county points that become straight lines are noticed', () => {
  // 26 tornadoes in 2026: 14 surveyed and 12 through county points.
  const previous = throughCounties(yearly(2026, { 2026: { surveyed: 14 } }), { 2026: 12 });
  const now = (count) => losses(throughCounties(yearly(2027, { 2026: { spc: 26, surveyed: 14 } }), { 2026: count }), previous);
  assert.deepEqual(now(12), []);
  assert.deepEqual(now(12 - DETAILED), []);
  assert.equal(now(11 - DETAILED).length, 1);
  assert.match(now(11 - DETAILED)[0], /^detailedPaths: /);
});

test('a single path that becomes a straight line stops the build', () => {
  assert.equal(SANITY.maxLost.detailedPaths, 0);
  const previous = throughCounties(yearly(2026), { 1995: 1 });
  const problems = losses(yearly(2026), previous);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^detailedPaths: .* 1 lost counted by year, 0 allowed$/);
});

test('in the year SPC takes over, a path that gets a survey line is not a loss, but one that gets nothing is', () => {
  const previous = throughCounties(yearly(2026, { 2026: { surveyed: 14 } }), { 2026: 12 });
  const now = (surveyed, count) => (
    losses(throughCounties(yearly(2027, { 2026: { spc: 26, surveyed } }), { 2026: count }), previous));
  assert.deepEqual(now(26, 0), []);
  assert.deepEqual(now(20, 6), []);
  assert.equal(now(20, 5).length, 1);
  assert.match(now(20, 5)[0], /^detailedPaths: .* 1 lost counted by year/);
});

test('surveys lost in the year SPC takes over do not hide a path that lost its county points in another', () => {
  const previous = throughCounties(yearly(2026), { 1995: 1 });
  const now = throughCounties(yearly(2027, { 2026: { spc: 26, surveyed: 18 } }), { 2026: 2 });
  assert.match(losses(now, previous).join('; '), /^detailedPaths: .* 1 lost counted by year, 0 allowed$/);
});

test('in the year SPC takes over, a survey that becomes county points does not hide a path that becomes straight', () => {
  // 26 tornadoes in 2026: 14 surveyed and 12 through county points. Afterwards 13 and 12, and one more straight line.
  const previous = throughCounties(yearly(2026, { 2026: { surveyed: 14 } }), { 2026: 12 });
  const now = throughCounties(yearly(2027, { 2026: { spc: 26, surveyed: 13 } }), { 2026: 12 });
  assert.match(losses(now, previous).join('; '), /^detailedPaths: .* 1 lost counted by year, 0 allowed$/);
});

// --- Each tornado is compared with itself where ids stay the same ----------------------------

/** 2020 has 40 SPC tornadoes: 0 to 19 surveyed, 20 to 29 through county points, 30 to 39 straight. */
const drawn = () => throughCounties(yearly(2026), { 2020: 10 });

/** The same file with single tornadoes changed, by id. `null` takes a tornado out. */
const changed = (file, changes) => ({
  ...file, tornadoes: file.tornadoes.flatMap((tornado) => {
    const change = changes[tornado.id];
    return change === null ? [] : [{ ...tornado, ...change }];
  }),
});
const partsLost = (changes, previous = drawn()) => losses(changed(previous, changes), previous)
  .map((problem) => problem.replace(/^(\w+): .*; (\d+) lost .*$/, '$1 $2'));

test('a path that loses its county points is noticed, whatever another path in that year gains', () => {
  assert.deepEqual(partsLost({ 'spc-2020-20': { geom: 'line' }, 'spc-2020-30': { geom: 'survey' } }), ['detailedPaths 1']);
  assert.deepEqual(
    partsLost({ 'spc-2020-20': { geom: 'line' }, 'spc-2020-30': { geom: 'segments', path: COUNTY_POINTS } }), ['detailedPaths 1']);
  assert.deepEqual(partsLost({ 'spc-2020-20': { geom: 'survey' } }), [], 'a survey line for the same tornado is a gain');
});

test('a lost survey line is noticed, whatever another path in that year gains, and is reported once', () => {
  assert.deepEqual(partsLost({ 'spc-2020-0': { geom: 'line' }, 'spc-2020-30': { geom: 'survey' } }), ['surveyed 1']);
  assert.deepEqual(partsLost({ 'spc-2020-0': { geom: 'segments', path: COUNTY_POINTS } }), ['surveyed 1']);
  assert.deepEqual(
    partsLost({ 'spc-2020-0': { geom: 'line' }, 'spc-2020-20': { geom: 'line' } }), ['surveyed 1', 'detailedPaths 1']);
});

test('a path that loses only some of its county points is noticed', () => {
  const kept = (length) => ({ 'spc-2020-20': { path: COUNTY_POINTS.slice(0, length) } });
  assert.deepEqual(partsLost(kept(4)), []);
  assert.deepEqual(partsLost(kept(3)), ['detailedPaths 1']);
  assert.deepEqual(partsLost({ 'spc-2020-20': { path: [...COUNTY_POINTS, [34.5, -93.5]] } }), [], 'more points are a gain');
});

test('a tornado SPC takes out or gives another id is lost with its path, though a new one appears', () => {
  assert.deepEqual(partsLost({ 'spc-2020-30': null }), [], 'one straight line is within the limit for SPC');
  assert.deepEqual(partsLost({ 'spc-2020-20': null }), ['detailedPaths 1']);
  assert.deepEqual(partsLost({ 'spc-2020-0': { id: 'spc-2020-99' } }), ['surveyed 1']);
  assert.deepEqual(partsLost({ 'spc-2020-20': { id: 'spc-2020-99' } }), ['detailedPaths 1']);
});

test('in the current year a survey may move to NCEI, but an NCEI tornado must keep its own', () => {
  // 2026 has 20 surveyed NCEI tornadoes, then 6 from the surveys alone, which are straight lines here.
  const previous = changed(drawn(), { 'dat-2026-25': { geom: 'survey' } });
  assert.deepEqual(partsLost({ 'dat-2026-25': { id: 'ncei-2026-99', source: 'ncei' } }, previous), []);
  assert.deepEqual(partsLost({ 'ncei-2026-0': { geom: 'line' }, 'dat-2026-20': { geom: 'survey' } }, previous), ['surveyed 1']);
});

test('a new survey in the current year does not hide a loss in an earlier one', () => {
  const gain = { 'dat-2026-25': { id: 'ncei-2026-99', source: 'ncei', geom: 'survey' } };
  assert.deepEqual(partsLost(gain), []);
  assert.deepEqual(partsLost({ ...gain, 'spc-2020-0': { geom: 'line' } }), ['surveyed 1']);
  assert.deepEqual(partsLost({ ...gain, 'spc-2020-20': { geom: 'line' } }), ['detailedPaths 1']);
});

test('the message does not claim a smaller number when a gain makes up for the loss', () => {
  const [problem] = losses(changed(drawn(), { 'spc-2020-0': { geom: 'line' }, 'spc-2020-30': { geom: 'survey' } }), drawn());
  assert.match(problem, /^surveyed: 220 tornadoes, against 220 in the existing file; 1 lost counted by year, 0 allowed$/);
});

test('a rejected row that may be a tornado in Arkansas stops the build, others do not', () => {
  const entry = (kind, blocking) => ({ kind, blocking, source: 'spc', id: 'line 7', reason: 'has 3 fields' });
  const problems = sanity(build(), { reportEntries: [entry('rejected-row', true), entry('rejected-row', false), entry('chained')] });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /spc line 7: has 3 fields/);
});
