// The same build rules, applied to the states that are not Arkansas.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { normaliseCounties, normalisePlaces } from '../../scripts/lib/boundaries.mjs';
import { describeCoverage, isCovered } from '../../scripts/lib/coverage.mjs';
import { dropDuplicates, noteRepeats } from '../../scripts/lib/duplicates.mjs';
import { readReports, reportsInUse } from '../../scripts/lib/iem.mjs';
import { gatherInputs, parsePage, parseReports } from '../../scripts/lib/inputs.mjs';
import { countiesInAccounts, countiesNamed, PARISH_WORDS } from '../../scripts/lib/narrative.mjs';
import { NEIGHBOUR_OVERRIDES, SPC_FIXES } from '../../scripts/lib/neighbour-overrides.mjs';
import { readRoster } from '../../scripts/lib/ncei.mjs';
import { createReport } from '../../scripts/lib/report.mjs';
import { toPublic } from '../../scripts/lib/serialize.mjs';
import { readSpc } from '../../scripts/lib/spc.mjs';
import { ARKANSAS, STATE_CODES, stateProfile } from '../../scripts/lib/states.mjs';
import { readSurveys, surveysNear } from '../../scripts/lib/surveys.mjs';
import { windowForNight } from '../../scripts/lib/time.mjs';
import { countiesInWarning } from '../../scripts/lib/ugc.mjs';
import { csvOf, nceiRow, ofKind, spcRow, surveyFeature, tornadoRecord } from './helpers/fixtures.mjs';
import { countyFeatures, placeFeature } from './helpers/world.mjs';

const [LA, MO, OK, TN, TX] = ['LA', 'MO', 'OK', 'TN', 'TX'].map(stateProfile);
const NIGHT = windowForNight('2026-12-22');

// --- Which state -----------------------------------------------------------------

test('seven states are known, each with a file, a share field and offices of its own', () => {
  assert.deepEqual(STATE_CODES, ['AR', 'LA', 'MS', 'MO', 'OK', 'TN', 'TX']);
  assert.equal(stateProfile('AR'), ARKANSAS);
  assert.equal(ARKANSAS.output, 'data/tornado-data.js');
  assert.deepEqual([TX.output, TX.shareKey, TX.fips], ['assets/data/tornado-data-tx.js', 'tx', '48']);
  const outputs = STATE_CODES.map((code) => stateProfile(code).output);
  assert.equal(new Set(outputs).size, 7);
  for (const code of STATE_CODES) assert.ok(stateProfile(code).offices.length >= 4, code);
});

test('a state that is not on the list is refused before anything is read or written', async () => {
  for (const code of ['KS', 'tx', '', '../../x', '__proto__', 'constructor']) assert.throws(() => stateProfile(code), /Unknown state/, code);
  const script = fileURLToPath(new URL('../../scripts/build-data.mjs', import.meta.url));
  const { status, stderr } = await new Promise((resolve) => {
    // A failed build is a result to check, so its exit code is returned and not thrown.
    execFile(process.execPath, [script, '--state', '../\u001b[31mTX'], (error, _, output) => resolve({ status: error?.code ?? 0, stderr: output }));
  });
  assert.equal(status, 1);
  assert.match(stderr, /Unknown state/);
  assert.ok(!stderr.includes('\u001b'), 'the value is printed without control characters');
});

test('county codes follow each state\'s own numbering', () => {
  assert.equal(TX.countyFips('507'), '48507');
  assert.equal(TX.countyFips('0'), null);
  assert.equal(MO.countyFips('186'), '29186', 'Ste. Genevieve has an even number');
  assert.equal(MO.countyFips('510'), '29510', 'the city of St. Louis');
  assert.equal(LA.countyFips('127'), '22127');
  for (const [state, code] of [[TX, '509'], [TX, '2'], [MO, '677'], [MO, '188'], [LA, '129'], [TN, '191'], [OK, '155']]) {
    assert.throws(() => state.countyFips(code), RangeError, `${state.code} ${code}`);
  }
});

test('a state knows its neighbors and no other state', () => {
  assert.equal(TX.stateFromName('NEW MEXICO'), 'NM');
  assert.equal(TX.stateFromName('MISSOURI'), null);
  assert.equal(TN.stateFromFips('37'), 'NC');
  assert.deepEqual(OK.neighbourFips, ['05', '08', '20', '29', '35', '48']);
});

test('a warning\'s county range skips numbers that are no county', () => {
  const text = (codes) => `\n${codes}-230615-\n`;
  assert.deepEqual(countiesInWarning(text('MOC183>189'), MO), ['29183', '29185', '29186', '29187', '29189']);
  assert.deepEqual(countiesInWarning(text('MOC510-ARC001'), MO), ['29510']);
  assert.throws(() => countiesInWarning(text('MOC188'), MO), /county/);
});

// --- Tornado lists ---------------------------------------------------------------

const readSpcFor = (state, rows) => {
  const report = createReport();
  const spc = readSpc({
    tornadoesCsv: csvOf(rows.filter(({ sg }) => sg === '1')), segmentsCsv: csvOf(rows), startYear: 1977, report, state,
  });
  return { ...spc, report };
};

test('the state\'s part of a tornado is kept under its own code, for either side of the border', () => {
  const shared = { om: '700', ns: '2', slon: '-94.5', elon: '-94.4' };
  const rows = [
    spcRow({ ...shared, st: 'OK', sn: '0', inj: '10', len: '12' }),
    spcRow({ ...shared, st: 'OK', sg: '2', inj: '4', len: '7' }),
    spcRow({ ...shared, st: 'TX', sg: '2', inj: '6', len: '5', f1: '37' }),
  ];
  const [oklahoma] = readSpcFor(OK, rows).tornadoes;
  const [texas] = readSpcFor(TX, rows).tornadoes;
  assert.deepEqual([oklahoma.inj, oklahoma.ok.inj, texas.inj, texas.tx.inj], [10, 4, 10, 6]);
  assert.deepEqual([oklahoma.officialCounties, texas.officialCounties], [['40001'], ['48037']]);
  assert.ok(!('ar' in texas) && !('tx' in oklahoma));
  assert.deepEqual(readSpcFor(ARKANSAS, rows).tornadoes, []);
});

test('Eastern, Mountain and daylight times become CST, and an unknown zone blocks the build', () => {
  const timeIn = (state, name, zone) => {
    const report = createReport();
    const row = nceiRow({ STATE: name, CZ_TIMEZONE: zone, BEGIN_DATE_TIME: '07-MAR-26 00:30:00', END_DATE_TIME: '07-MAR-26 00:40:00' });
    const [tornado] = readRoster(csvOf([row]), report, state).tornadoes;
    return tornado ? `${tornado.date} ${tornado.time}` : ofKind(report, 'rejected-row').map(({ blocking }) => blocking);
  };
  assert.equal(timeIn(TN, 'TENNESSEE', 'CST-6'), '2026-03-07 00:30');
  assert.equal(timeIn(TN, 'TENNESSEE', 'EST-5'), '2026-03-06 23:30');
  assert.equal(timeIn(TN, 'TENNESSEE', 'EDT-4'), '2026-03-06 22:30');
  assert.equal(timeIn(TX, 'TEXAS', 'MST-7'), '2026-03-07 01:30');
  assert.equal(timeIn(TX, 'TEXAS', 'CDT-5'), '2026-03-06 23:30');
  assert.deepEqual(timeIn(TX, 'TEXAS', 'PST-8'), [true]);
  assert.deepEqual(timeIn(ARKANSAS, 'ARKANSAS', 'EST-5'), [true], 'Arkansas has one time zone');
});

test('one tornado filed from both sides of a time zone border is joined', () => {
  const rows = [
    nceiRow({ EVENT_ID: '1', STATE: 'TENNESSEE', CZ_TIMEZONE: 'CST-6', END_LAT: '35.9', END_LON: '-85', BEGIN_LAT: '35.9', BEGIN_LON: '-85.1' }),
    nceiRow({
      EVENT_ID: '2', STATE: 'TENNESSEE', CZ_FIPS: '3', CZ_TIMEZONE: 'EST-5', BEGIN_LAT: '35.9', BEGIN_LON: '-85', END_LAT: '35.9', END_LON: '-84.9',
      BEGIN_DATE_TIME: '07-MAR-26 13:05:00', END_DATE_TIME: '07-MAR-26 13:10:00',
    }),
  ];
  const { tornadoes } = readRoster(csvOf(rows), createReport(), TN);
  assert.deepEqual(tornadoes.map(({ id, officialCounties }) => [id, officialCounties]), [['ncei-1', ['47001', '47003']]]);
});

/** A row of Clay County, and one 0.3 mile and a minute further on. */
const rosterOf = (state, changes) => {
  const report = createReport();
  const first = nceiRow({ EVENT_ID: '1324378', STATE: state.name.toUpperCase(), CZ_NAME: 'CLAY' });
  const second = nceiRow({
    EVENT_ID: '2', STATE: state.name.toUpperCase(), CZ_FIPS: '3', CZ_NAME: 'WHITE', BEGIN_LON: '-93.795', END_LON: '-93.7',
    BEGIN_DATE_TIME: '07-MAR-26 12:06:00', END_DATE_TIME: '07-MAR-26 12:09:00', ...changes,
  });
  return { report, ...readRoster(csvOf([first, second]), report, state) };
};

test('rows of two counties join across a small gap, rows of one county do not', () => {
  const count = (changes) => rosterOf(LA, changes).tornadoes.length;
  assert.equal(count({}), 1);
  assert.equal(count({ BEGIN_LON: '-93.79' }), 2, 'more than half a mile');
  assert.equal(count({ BEGIN_DATE_TIME: '07-MAR-26 12:08:00' }), 2, 'three minutes later');
  assert.equal(count({ CZ_NAME: 'CLAY', CZ_FIPS: '1' }), 2, 'the same county');
});

test('an exact continuation is preferred to one that is only near', () => {
  const at = { BEGIN_DATE_TIME: '07-MAR-26 12:05:00', END_DATE_TIME: '07-MAR-26 12:09:00', END_LON: '-93.7' };
  const { tornadoes } = readRoster(csvOf([
    nceiRow({ EVENT_ID: '1', CZ_NAME: 'CLAY' }), nceiRow({ ...at, EVENT_ID: '2', CZ_FIPS: '3', CZ_NAME: 'WHITE', BEGIN_LON: '-93.8' }),
    nceiRow({ ...at, EVENT_ID: '3', CZ_FIPS: '5', CZ_NAME: 'POPE', BEGIN_LON: '-93.795', END_LAT: '34.3' }),
  ]), createReport());
  assert.deepEqual(tornadoes.map(({ sourceId }) => sourceId).toSorted(), ['1+2', '3']);
});

test('a row reviewed as a tornado of its own is not joined, and a changed row stops the build', () => {
  const own = { EVENT_ID: '1324386', BEGIN_LON: '-93.8' };
  assert.equal(rosterOf(stateProfile('MS'), own).tornadoes.length, 2);
  assert.equal(rosterOf(LA, own).tornadoes.length, 1);
  assert.throws(() => rosterOf(stateProfile('MS'), { EVENT_ID: '899311' }), /899311: county is now 28003; review/);
});

test('a reviewed SPC field is corrected, and a changed one stops the build', () => {
  const row = { om: '839', yr: '1984', date: '1984-10-16', st: 'MO', f1: '43', f2: '677', f3: '225' };
  const { tornadoes, report } = readSpcFor(MO, [spcRow(row)]);
  assert.deepEqual(tornadoes[0].officialCounties, ['29043', '29077', '29225']);
  assert.ok(ofKind(report, 'overridden').length > 0);
  assert.throws(() => readSpcFor(MO, [spcRow({ ...row, f2: '77' })]), /f2 is now 77; review/);
  assert.equal(ofKind(readSpcFor(MO, [spcRow({ ...row, om: '840' })]).report, 'rejected-row')[0].blocking, true, 'only the reviewed row is corrected');
});

test('every reviewed correction gives its evidence, and every changed figure is noted', () => {
  for (const fix of Object.values(SPC_FIXES).flat()) assert.ok(fix.evidence.length > 40 && fix.from !== fix.to, fix.om);
  for (const [code, fixes] of Object.entries(SPC_FIXES)) {
    for (const { date, om, to } of fixes) {
      const id = `spc-${date.replaceAll('-', '')}-`;
      assert.ok(NEIGHBOUR_OVERRIDES[code].some((row) => row.note && [id + om, id + to].includes(row.id)), `${code} ${date} ${om} has no note`);
    }
  }
  for (const [code, rows] of Object.entries(NEIGHBOUR_OVERRIDES)) {
    assert.ok(STATE_CODES.includes(code), code);
    for (const [id, own] of Map.groupBy(rows, (row) => row.id)) {
      assert.ok(own.some(({ note }) => note), `${id} has no note`);
      assert.ok(own.every(({ evidence }) => evidence), `${id} has no evidence`);
    }
  }
});

test('SPC records with one time and place are all kept and say so; NCEI repeats count once', () => {
  const report = createReport();
  const twins = [tornadoRecord({ id: 'spc-1' }), tornadoRecord({ id: 'spc-2', ef: 2 }), tornadoRecord({ id: 'spc-3', time: '13:00' })];
  const noted = dropDuplicates(noteRepeats(twins, report), report);
  assert.deepEqual(noted.map(({ id }) => id), ['spc-1', 'spc-2', 'spc-3']);
  assert.match(noted[0].notes[0], /SPC lists 2 tornadoes with this same time and location/);
  assert.equal(noted[2].notes, undefined);
  assert.equal(dropDuplicates([tornadoRecord({ id: 'ncei-1' }), tornadoRecord({ id: 'ncei-2' })], report).length, 1);
});

test('coverage follows the state\'s own offices', () => {
  const survey = { epoch: Date.parse('2026-03-07T18:00:00Z'), offices: ['FWD'] };
  assert.equal(isCovered(survey, new Set(['FWD 202603']), TX), true);
  assert.equal(isCovered(survey, new Set(['LZK 202603']), TX), false);
  assert.throws(() => describeCoverage(new Set(['LZK 202603']), 2026, TX), /No Texas office has filed/);
});

// --- Surveys and reports -----------------------------------------------------------

test('a survey without a rating or with a negative width is still a line', () => {
  const report = createReport();
  const [unrated, narrow] = readSurveys([surveyFeature({ id: 1, efscale: 'N/A' }), surveyFeature({ id: 2, width: -50 })], report);
  assert.deepEqual([unrated.ef, narrow.widYd], [-1, null]);
  assert.deepEqual(report.entries.map(({ kind, id }) => [kind, id]), [['unusable-width', '2']]);
  for (const wrong of [{ fatalities: -1 }, { injuries: -5 }, { length: -2 }]) {
    const strict = createReport();
    assert.deepEqual(readSurveys([surveyFeature(wrong)], strict), []);
    assert.equal(ofKind(strict, 'rejected-row')[0].blocking, true, JSON.stringify(wrong));
  }
});

test('only surveys at or near the state are read', () => {
  const near = surveysNear({ south: 34, north: 35, west: -94, east: -93 }, [
    surveyFeature({ id: 1 }), surveyFeature({ id: 2, path: [[34.5, -94.2], [34.5, -94.3]] }),
    surveyFeature({ id: 3, path: [[39, -97], [39.1, -97]] }), { ...surveyFeature({ id: 4 }), geometry: null },
  ]);
  assert.deepEqual(near.map(({ attributes }) => attributes.objectid), [1, 2, 4], 'one without a line is left for the reader to refuse');
});

test('a typing error stops the build only in a report that is used', () => {
  const report = (changes) => ({ properties: {
    st: 'TX', valid: '2026-07-14T12:44:00Z', type: 'F', typetext: 'FLASH FLOOD', city: 'A', county: 'B', lat: 9.33, lon: -99.29, source: '', remark: '', ...changes,
  } });
  const used = (changes) => readReports(reportsInUse([report(changes)], NIGHT.night), TX);
  assert.deepEqual(used({}), [], 'a flood in July');
  for (const changes of [{ type: 'T' }, { valid: '2026-12-23T01:00:00Z' }, { valid: null }]) {
    assert.throws(() => used(changes), RangeError, JSON.stringify(changes));
  }
});

const answer = (features, extra = {}) => Buffer.from(JSON.stringify({ features, ...extra }));

test('an answer that reaches a server\'s limit is not taken for a full one', () => {
  assert.equal(parseReports(answer(Array(9_999).fill({}))).length, 9_999);
  assert.throws(() => parseReports(answer(Array(10_000).fill({}))), /cut short/);
  assert.equal(parsePage(answer(Array(1_000).fill({}), { exceededTransferLimit: true })).length, 1_000);
  assert.throws(() => parsePage(answer(Array(999).fill({}), { exceededTransferLimit: true })), /cut short/);
});

/** Runs gatherInputs for Texas with a server that holds `surveys` survey lines. */
async function gatherTexas(surveys, objectIdOf = (index) => index) {
  const requests = [];
  const index = Array.from({ length: 50 }, (_, year) => `StormEvents_details-ftp_v1.0_d${1977 + year}_c20261119.csv.gz`).join('\n');
  const get = async (name, url, { parse }) => {
    requests.push({ name, url: new URL(url) });
    if (name.endsWith('.gz')) return { value: '', retrieved: '2026-12-23T12:00:00Z' };
    const offset = Number(new URL(url).searchParams.get('resultOffset'));
    const page = Array.from({ length: Math.min(1_000, surveys - offset) }, (_, row) => ({ attributes: { objectid: objectIdOf(offset + row) } }));
    const others = name.startsWith('iem-reports') ? answer([{ from: name }]) : answer([]);
    const content = name.startsWith('dat-lines') ? answer(page) : others;
    return { value: parse(name.startsWith('ncei') ? Buffer.from(index) : content), retrieved: '2026-12-23T12:00:00Z' };
  };
  return { inputs: await gatherInputs(get, NIGHT, TX), requests };
}

test('a long survey list is read page by page, whole and without repeats', async () => {
  for (const [size, pages] of [[2_500, 3], [2_000, 3], [10, 1]]) {
    const { inputs, requests } = await gatherTexas(size);
    assert.equal(inputs.surveys.value.length, size);
    assert.equal(requests.filter(({ name }) => name.startsWith('dat-lines')).length, pages, String(size));
  }
  await assert.rejects(gatherTexas(2_500, (index) => index % 1_500), /changed while it was read/);
  await assert.rejects(gatherTexas(Infinity), /does not end/);
});

test('files that differ between states have names of their own, and reports come office by office', async () => {
  const { inputs, requests } = await gatherTexas(10);
  const names = requests.map(({ name }) => name);
  for (const name of ['counties-TX.json', 'places-TX.json', 'population-TX.csv', 'states-TX.json', 'iem-warnings-2026-12-22-TX.json']) assert.ok(names.includes(name), name);
  assert.equal(new Set(names).size, names.length);
  assert.equal(inputs.yearReports.value.length, TX.offices.length);
  assert.ok(requests.find(({ name }) => name === 'population-TX.csv').url.pathname.endsWith('/sub-est2024_48.csv'));
  assert.equal(requests.find(({ name }) => name === 'counties-TX.json').url.searchParams.get('where'), "STATE IN ('48')");
});

// --- Names -------------------------------------------------------------------------

test('parishes are found in Louisiana\'s accounts', () => {
  const counties = [{ name: 'Caddo', fips: '22015' }, { name: 'Bossier', fips: '22017' }, { name: 'Union', fips: '22111' }];
  const named = (text) => countiesNamed(text, counties, PARISH_WORDS);
  assert.deepEqual(named('crossed from Caddo Parish into Bossier Parish near Union'), ['22015', '22017']);
  assert.deepEqual(named('in Caddo and Bossier Parishes'), ['22015', '22017']);
  assert.deepEqual(named('along Union Parish Road 7'), []);
});

test('accounts are read one by one, so many county rows do not add up to a text that is too long', () => {
  const counties = [{ name: 'Clay', fips: '1' }, { name: 'White', fips: '2' }];
  const long = (text) => text + ' '.repeat(15_000);
  assert.deepEqual(countiesInAccounts([long('in White County'), long('in Clay County'), long('in Clay County')], counties), ['1', '2']);
});

test('the city of St. Louis is not mistaken for St. Louis County', () => {
  const [county, city] = countyFeatures();
  county.properties = { GEOID: '29189', BASENAME: 'St. Louis', LSADC: '06' };
  city.properties = { GEOID: '29510', BASENAME: 'St. Louis', LSADC: '25' };
  assert.deepEqual(normaliseCounties([county, city]).map(({ name }) => name).toSorted(), ['St. Louis', 'St. Louis city']);
});

test('villages are places too, and merged cities have their everyday names', () => {
  const places = normalisePlaces([
    placeFeature({ geoid: '4752006', name: 'Nashville-Davidson metropolitan government (balance)', south: 36, west: -87, kind: '00' }),
    placeFeature({ geoid: '4700100', name: 'Small', south: 35, west: -87, kind: '47' }),
  ], csvOf([{ SUMLEV: '162', STATE: '47', PLACE: '52006', POPESTIMATE2024: '700000' }, { SUMLEV: '162', STATE: '48', PLACE: '00100', POPESTIMATE2024: '5' }]), createReport(), TN);
  const found = (geoid) => places.find((place) => place.geoid === geoid);
  assert.deepEqual([found('4752006').name, found('4752006').kind, found('4752006').pop], ['Nashville', 'city', 700_000]);
  assert.deepEqual([found('4700100').kind, found('4700100').pop], ['village', null], 'another state\'s place has the same number');
});

test('the published file names its state, and Arkansas\'s stays as it was', () => {
  const dataset = {
    generatedAt: 'x', window: {}, sources: [], counties: [], places: [], lastNight: {},
    tornadoes: [tornadoRecord({ multiState: true, tx: null, startState: 'OK' })],
  };
  const texas = toPublic(dataset, TX);
  assert.deepEqual(Object.keys(texas).slice(0, 3), ['schemaVersion', 'state', 'generatedAt']);
  assert.deepEqual([texas.state, texas.tornadoes[0].tx, 'ar' in texas.tornadoes[0]], ['TX', null, false]);
  assert.ok(!('state' in toPublic(dataset)));
});
