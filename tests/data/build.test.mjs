// The build script as a whole, on made-up sources and with no network. See helpers/build-sandbox.mjs.
// Every case works in its own copy of one good build, so the cases can run side by side.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { deserialize } from '../../scripts/lib/serialize.mjs';
import { createSandbox, goodSources, reportFeature } from './helpers/build-sandbox.mjs';
import { spcRow, surveyFeature } from './helpers/fixtures.mjs';

const HOSTILE = '\u001b[2J\u0007\u009b31m\u2028\u202e\r\nforged line';
const UNPRINTABLE = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u;

let original;
let good;
before(async () => {
  original = createSandbox();
  original.writeSources(goodSources());
  const { status, stderr } = await original.run();
  assert.equal(status, 0, stderr);
  good = original.readOutput();
});
after(() => original.remove());

/** Runs `check` on a copy of the good build and removes the copy. */
async function inCopy(check) {
  const sandbox = original.clone();
  try {
    await check(sandbox);
  } finally {
    sandbox.remove();
  }
}

/** Refreshes from sources changed by `change`, which may also damage single files afterwards. */
function refreshWith(sandbox, change, damage = () => {}) {
  const sources = goodSources();
  change(sources);
  sandbox.writeSources(sources);
  damage(sandbox);
  return sandbox.run('--refresh');
}

const nothing = () => {};
const REFUSED = [
  ['SPC cut to a few rows', (s) => { s.spcFiller = 10; }, nothing, /SPC has only \d+ rows/],
  ['an empty survey list', (s) => { s.surveys = []; }, nothing, /only 0 damage-survey lines/],
  ['a new NCEI file without a tornado it had', (s) => { s.nceiStamp = '20261219'; s.nceiRows[0].STATE = 'TEXAS'; }, nothing,
    /currentYear: 0 tornadoes, down from 1/],
  ['a web page instead of data', nothing, (sandbox) => sandbox.putRaw('warnings.json', '<html>sorry</html>'), /Build stopped/],
  ['a bad Arkansas row', (s) => { s.spcRows.push(spcRow({ om: '99999', mag: '7' })); }, nothing,
    /rejected Arkansas or unreadable row.*99999/],
  // Only the page's own validator (assets/js/validate.js) objects to this one.
  ['a county without a name', (s) => { s.counties[4].properties.BASENAME = ' '; }, nothing, /counties row 5: bad name/],
];

describe('the build', { concurrency: 6 }, () => {
  test('publishes every tornado and counts no warning or report as one', () => {
    const data = deserialize(good);
    assert.equal(data.tornadoes.length, 1_601);
    assert.equal(data.counties.length, 75);
    assert.deepEqual(
      [data.lastNight.confirmedTornadoes, data.lastNight.warnings.length, data.lastNight.reports.length], [0, 1, 1]);
    assert.deepEqual(data.lastNight.warnings[0].counties, ['05001', '05003']);
    assert.deepEqual(data.tornadoes.map(({ date }) => date), data.tornadoes.map(({ date }) => date).toSorted());
  });

  test('gives the same bytes from the same downloads', () => inCopy(async (sandbox) => {
    sandbox.removeOutput();
    assert.equal((await sandbox.run()).status, 0);
    assert.equal(sandbox.readOutput(), good);
  }));

  test('lists tornadoes in time order, whatever the order in the source', () => inCopy(async (sandbox) => {
    const { status, stderr } = await refreshWith(sandbox, (sources) => { sources.spcRows.reverse(); });
    assert.equal(status, 0, stderr);
    const idsIn = (text) => deserialize(text).tornadoes.map(({ id }) => id);
    assert.deepEqual(idsIn(sandbox.readOutput()), idsIn(good));
  }));

  for (const [label, change, damage, pattern] of REFUSED) {
    test(`leaves the last good file in place after ${label}`, () => inCopy(async (sandbox) => {
      const { status, stdout, stderr } = await refreshWith(sandbox, change, damage);
      assert.equal(status, 1, stdout.slice(-300));
      assert.match(stderr, pattern);
      assert.match(stderr, /existing file is unchanged/);
      assert.equal(sandbox.readOutput() === good, true, 'the published file changed');
      assert.deepEqual(sandbox.outputFiles(), ['tornado-data.js']);
    }));
  }

  function assertPrintable({ stdout, stderr }, pattern) {
    const text = stdout + stderr;
    for (const line of text.split('\n')) assert.doesNotMatch(line, UNPRINTABLE, JSON.stringify(line.slice(0, 200)));
    assert.doesNotMatch(text, /^forged line/m);
    assert.match(text, pattern, 'the hostile text should have been printed in a safe form');
  }

  test('prints no hostile source text raw in its report', () => inCopy(async (sandbox) => {
    const result = await refreshWith(sandbox, (sources) => {
      sources.surveys[0].attributes.event_id = `swath ${HOSTILE}`;
      sources.spcRows.push(spcRow({ om: '99998', st: 'OK', mag: `x${HOSTILE}` }));
    });
    assert.equal(result.status, 0, result.stderr.slice(-500));
    assertPrintable(result, /swath \?/);
  }));

  test('prints no hostile source text raw when it fails', () => inCopy(async (sandbox) => {
    const result = await refreshWith(sandbox, (sources) => { sources.places[0].properties.LSADC = HOSTILE; });
    assert.equal(result.status, 1);
    assertPrintable(result, /Build stopped.*kind of place \?/);
  }));

  test('stops for a night in 2027 with the reason', () => inCopy(async (sandbox) => {
    const { status, stderr } = await sandbox.run('--night', '2027-01-05');
    assert.equal(status, 1);
    assert.match(stderr, /2027/);
    assert.match(stderr, /docs\/DATA\.md/);
    assert.equal(sandbox.readOutput() === good, true, 'the published file changed');
  }));

  test('counts last night\'s tornado once a refresh brings its survey', () => inCopy(async (sandbox) => {
    const { status, stderr } = await refreshWith(sandbox, (sources) => {
      sources.surveys.push(surveyFeature({ id: 5_000, at: '2026-12-23T05:40:00Z' }));
      sources.reports.push(reportFeature({ valid: '2026-12-23T05:41:00Z' }));
    });
    assert.equal(status, 0, stderr);
    const data = deserialize(sandbox.readOutput());
    assert.equal(data.lastNight.confirmedTornadoes, 1);
    assert.equal(data.lastNight.reports.length, 2);
    const added = data.tornadoes.at(-1);
    assert.deepEqual(
      [added.id, added.date, added.time, added.source, added.prelim], ['dat-5000', '2026-12-22', '23:40', 'dat', true]);
  }));
});
