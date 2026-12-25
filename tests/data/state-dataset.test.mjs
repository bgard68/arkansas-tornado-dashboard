// The whole build for a state that is not Arkansas, on made-up sources. Arkansas is the default
// of every step, so a step that is not told the state would quietly use Arkansas's rules. Each
// assertion below is about one such step.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildDataset } from '../../scripts/lib/dataset.mjs';
import { createReport } from '../../scripts/lib/report.mjs';
import { stateProfile } from '../../scripts/lib/states.mjs';
import { windowForNight } from '../../scripts/lib/time.mjs';
import { csvOf, nceiRow, ofKind, spcRow, surveyFeature } from './helpers/fixtures.mjs';
import { countyFeatures, placeFeature, stateFeatures } from './helpers/world.mjs';

const RETRIEVED = '2026-12-25T10:00:00Z';
const PRODUCT = '202612230537-KSHV-WFUS54-TORSHV';
const source = (value) => ({ value, retrieved: RETRIEVED });

/** The made-up Arkansas under Louisiana's numbers, with Texas to the west of it. */
const parishes = countyFeatures();
for (const { properties } of parishes) properties.GEOID = `22${properties.GEOID.slice(2)}`;
const texas = stateFeatures();
texas[0].properties.GEOID = '48';

const louisiana = (changes) => spcRow({ st: 'LA', stf: '22', ...changes });
const crossing = { om: '700', ns: '2', slon: '-94.1', elon: '-93.9' };
const SPC = [
  louisiana({ om: '1', elat: '34.05', elon: '-93.7', len: '14' }),
  louisiana({ om: '2', date: '2001-05-01', yr: '2001', f1: '29' }),
  spcRow({ ...crossing, st: 'TX', sn: '0', inj: '10', f1: '0', len: '12' }),
  spcRow({ ...crossing, st: 'TX', sg: '2', inj: '4', len: '7' }),
  louisiana({ ...crossing, sg: '2', inj: '6', len: '5' }),
  spcRow({ om: '3', st: 'TX', date: '2002-05-01', yr: '2002' }),
  louisiana({ om: '4', date: '2003-05-01', yr: '2003', slat: '34.05', slon: '-95', elat: '34.05', elon: '-95' }),
];

const inLouisiana = { STATE: 'LOUISIANA', WFO: 'LCH' };
const pastRow = (id, county, from, to) => nceiRow({
  ...inLouisiana, EVENT_ID: id, CZ_FIPS: county, BEGIN_DATE_TIME: '01-MAY-00 12:00:00', END_DATE_TIME: '01-MAY-00 12:05:00',
  BEGIN_LAT: '34.05', BEGIN_LON: from, END_LAT: '34.05', END_LON: to,
});
const warning = {
  properties: {
    phenomena: 'TO', significance: 'W', status: 'NEW', wfo: 'LCH', eventid: 48, issue: '2026-12-23T05:37:00Z',
    expire: '2026-12-23T06:15:00Z', tornadotag: 'RADAR INDICATED', product_id: PRODUCT,
  },
  geometry: { type: 'MultiPolygon', coordinates: [parishes[0].geometry.coordinates] },
};
const stormReport = (st) => ({ properties: {
  st, valid: '2026-12-23T05:38:00Z', type: 'T', typetext: 'TORNADO', city: `Seen in ${st}`, county: 'X', lat: 34.1, lon: -93.9, source: '', remark: '',
} });

const inputs = {
  spcTornadoes: source(csvOf(SPC.filter(({ sg }) => sg === '1'))),
  spcSegments: source(csvOf(SPC)),
  stormEvents: { ...source(csvOf([
    nceiRow({ ...inLouisiana, EVENT_ID: '1' }),
    nceiRow({ EVENT_ID: '2', BEGIN_LAT: '34.3', END_LAT: '34.3' }),
  ])), name: 'details.csv.gz' },
  pastStormEvents: [{ retrieved: RETRIEVED, readText: () => csvOf([pastRow('3', '1', '-93.95', '-93.8'), pastRow('4', '3', '-93.8', '-93.7')]) }],
  // One in a month that Lake Charles has filed, one in a month for which only Little Rock has.
  surveys: source([
    surveyFeature({ id: 5, wfo: 'LCH', at: '2026-04-07T18:00:00Z', path: [[34.5, -93.9], [34.5, -93.8]] }),
    surveyFeature({ id: 6, wfo: 'LCH', at: '2026-03-20T18:00:00Z', path: [[34.7, -93.9], [34.7, -93.8]] }),
  ]),
  yearReports: source([stormReport('LA'), stormReport('AR')]),
  warnings: source([warning]),
  warningTexts: new Map([[PRODUCT, '\nLAC001-003-230615-\n']]),
  counties: source(parishes),
  states: source(texas),
  places: source([placeFeature({ geoid: '2200100', name: 'Spot', south: 34.06, west: -93.94 })]),
  population: source(csvOf([
    { SUMLEV: '162', STATE: '22', PLACE: '00100', POPESTIMATE2024: '1200' }, { SUMLEV: '162', STATE: '05', PLACE: '00100', POPESTIMATE2024: '7' },
  ])),
};

const report = createReport();
const { dataset } = buildDataset(inputs, windowForNight('2026-12-22'), report, { ...stateProfile('LA'), surveyedTornadoes: [] });
const find = (id) => dataset.tornadoes.find((tornado) => tornado.id === id);

test('only the state\'s own tornadoes are listed, from all three sources', () => {
  assert.deepEqual(dataset.tornadoes.map(({ id }) => id).toSorted(), [
    'dat-5', 'ncei-1', 'spc-20000501-1', 'spc-20000501-700', 'spc-20010501-2', 'spc-20030501-4',
  ]);
  assert.equal(find('dat-5').startState, 'LA');
  assert.deepEqual(ofKind(report, 'survey-not-listed').map(({ id }) => id), ['6']);
  assert.match(ofKind(report, 'survey-not-listed')[0].reason, /in Louisiana/);
});

test('a tornado from Texas has Louisiana\'s share', () => {
  const tornado = find('spc-20000501-700');
  assert.deepEqual([tornado.startState, tornado.inj, tornado.la.inj, 'ar' in tornado], ['TX', 10, 6, false]);
});

test('county rows of past years add their parish', () => {
  assert.deepEqual(find('spc-20000501-1').counties, ['22001', '22003']);
});

test('a location conflict is explained with the word parish', () => {
  const tornado = find('spc-20010501-2');
  assert.equal(tornado.locationConflict, true);
  assert.match(tornado.notes[0], /far from County 29 Parish, which .* Either the parish or/);
});

test('both border checks are about Louisiana', () => {
  assert.match(ofKind(report, 'excluded').find(({ id }) => id === '2002-05-01 3').reason, /without a part in Louisiana/);
  assert.deepEqual(ofKind(report, 'outside-louisiana').map(({ id }) => id), ['2003-05-01 4']);
});

test('populations, storm reports and warnings are Louisiana\'s', () => {
  assert.equal(dataset.places[0].pop, 1_200);
  assert.deepEqual(dataset.lastNight.reports.map(({ place }) => place), ['Seen in LA']);
  assert.deepEqual(dataset.lastNight.warnings.map(({ counties }) => counties), [['22001', '22003']]);
});

test('the sources say what was used for Louisiana', () => {
  const coverage = Object.fromEntries(dataset.sources.map((entry) => [entry.id, entry.coverage]));
  assert.match(coverage['spc-segments'], /^Louisiana part/);
  assert.match(coverage.ncei, /by .*LIX.* for 2026-03/);
  assert.match(coverage.ncei, /parish rows/);
  assert.match(coverage['census-boundaries'], /^Parishes/);
  assert.ok(dataset.sources.find(({ id }) => id === 'census-population').url.endsWith('_22.csv'));
});
