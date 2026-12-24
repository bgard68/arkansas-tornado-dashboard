// Which counties an NCEI account names. Many Arkansas county names are also ordinary words or
// surnames, so only a clear mention of the county may count as evidence.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countiesNamed } from '../../scripts/lib/narrative.mjs';
import { filingKey, readPastRows, readRoster } from '../../scripts/lib/ncei.mjs';
import { createReport } from '../../scripts/lib/report.mjs';
import { readSurveys } from '../../scripts/lib/surveys.mjs';
import { drawTracks } from '../../scripts/lib/tracks.mjs';
import { csvOf, nceiRow, surveyFeature, tornadoRecord } from './helpers/fixtures.mjs';
import { createWorld } from './helpers/world.mjs';

const COUNTIES = ['Clay', 'Greene', 'Hot Spring', 'Johnson', 'St. Francis', 'Union', 'White']
  .map((name) => ({ name, fips: name }));
const named = (text) => countiesNamed(text, COUNTIES);

test('a county is found by its full name, in any case and across line breaks', () => {
  assert.deepEqual(named('The tornado moved into Clay County and lifted.'), ['Clay']);
  assert.deepEqual(named('entered HOT SPRING\nCOUNTY near the river'), ['Hot Spring']);
  assert.deepEqual(named('from St. Francis County into Union County'), ['St. Francis', 'Union']);
});

test('a list of counties names each of them', () => {
  assert.deepEqual(named('damage in Clay and Greene Counties'), ['Clay', 'Greene']);
  assert.deepEqual(named('Clay, Greene, and White counties'), ['Clay', 'Greene', 'White']);
  assert.deepEqual(named('along the Clay-Greene County line'), ['Clay', 'Greene']);
});

test('ordinary words, longer names, roads and agencies are not counties that were hit', () => {
  const others = [
    '', 'White smoke rose from the clay soil.', 'A house on Union Street lost its roof.', 'Clayton County', 'near Hot Springs',
    'It crossed Johnson County Road 12.', 'reported by White County Emergency Management', 'the Union County Sheriff said',
  ];
  for (const text of others) assert.deepEqual(named(text), [], text);
});

test('a county name is matched as text, never as a pattern', () => {
  assert.deepEqual(named('It crossed StX Francis County.'), [], 'the dot is a dot');
  assert.deepEqual(countiesNamed('damage in Clay County', [{ name: 'C(.*)y', fips: 'pattern' }]), []);
  assert.deepEqual(countiesNamed('damage in Clay County', [{ name: 'Clay(', fips: 'open' }]), []);
});

test('an account far longer than any real one is refused, not cut or searched', () => {
  const clear = 'The tornado moved into Clay County. ';
  assert.deepEqual(named(clear + 'x'.repeat(20_000 - clear.length)), ['Clay']);
  assert.throws(() => named(clear + 'x'.repeat(20_001 - clear.length)), /account of 20001 characters; the limit is 20000/);
  assert.throws(() => named('Clay-'.repeat(16_000)), RangeError);
});

// --- From the NCEI file to the tornado that uses it --------------------------------

const ACCOUNT = { EVENT_NARRATIVE: 'The tornado ended just inside County 3 County.' };
const LINE = [[34.1, -93.9], [34.1, -93.795]];

function draw({ listed, countyRows = [] }) {
  const report = createReport();
  const surveys = readSurveys([surveyFeature({ path: LINE, at: new Date(listed[0].epoch).toISOString() })], report);
  const filed = new Set([filingKey('LZK', '202603')]);
  const [tornado] = drawTracks({ listed, surveys, countyRows, filed, until: Infinity }, createWorld(), report);
  assert.equal(tornado.geom, 'survey');
  return tornado.narrativeCounties;
}

test('a tornado of the current year brings the counties its own account names', () => {
  const listed = (changes) => readRoster(csvOf([nceiRow({ END_LON: '-93.8', ...changes })]), createReport()).tornadoes;
  assert.deepEqual(draw({ listed: listed(ACCOUNT) }), ['05003']);
  assert.deepEqual(draw({ listed: listed({}) }), []);
});

test('an SPC tornado brings the counties named in the NCEI rows matched to it', () => {
  const spc = tornadoRecord({ id: 'spc-20160307-1', sourceId: '2016-03-07 1', date: '2016-03-07' });
  const row = { BEGIN_DATE_TIME: '07-MAR-16 12:00:00', END_DATE_TIME: '07-MAR-16 12:05:00' };
  const rows = (...changes) => readPastRows(csvOf(changes.map((change) => nceiRow({ ...row, EVENT_NARRATIVE: '', ...change }))), createReport());
  assert.deepEqual(draw({ listed: [spc], countyRows: rows(ACCOUNT) }), ['05003']);
  const elsewhere = { ...ACCOUNT, EVENT_ID: '2', BEGIN_LAT: '34.9', END_LAT: '34.9' };
  assert.deepEqual(draw({ listed: [spc], countyRows: rows({}, elsewhere) }), [], 'the account of another tornado');
});
