import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filingKey, readRoster } from '../../scripts/lib/ncei.mjs';
import { createReport } from '../../scripts/lib/report.mjs';
import { attachSurveyLines, readSurveys, surveyToTornado } from '../../scripts/lib/surveys.mjs';
import { drawTracks } from '../../scripts/lib/tracks.mjs';
import { csvOf, nceiRow, ofKind, surveyFeature, tornadoRecord } from './helpers/fixtures.mjs';
import { createWorld } from './helpers/world.mjs';

const read = (...features) => readSurveys(features, createReport());

/** One degree of latitude is close to 69 miles. */
const MILE = 1 / 69;
const LINE = [[34.1, -93.9], [34.11, -93.85], [34.1, -93.8]];
const shifted = (path, miles) => path.map(([lat, lon]) => [lat + miles * MILE, lon]);

function attach(tornadoes, ...features) {
  const report = createReport();
  return { ...attachSurveyLines(tornadoes, read(...features), report), report };
}

test('a survey is read with its own figures, offices and line', () => {
  const [survey] = read(surveyFeature({
    id: 2841175, at: '2026-12-06T06:25:01Z', efscale: 'EF3', length: 5.4149, width: 900, injuries: 36, wfo: 'LZK,MEG', path: LINE,
  }));
  assert.equal(survey.objectId, '2841175');
  assert.deepEqual([survey.ef, survey.inj, survey.fat, survey.lenMi, survey.widYd], [3, 36, 0, 5.41, 900]);
  assert.deepEqual(survey.offices, ['LZK', 'MEG']);
  assert.deepEqual(survey.path, LINE, 'the toolkit writes [lon, lat]; the build uses [lat, lon]');
});

test('"not entered" is no casualties and an unknown width', () => {
  const [survey] = read(surveyFeature({ injuries: -99, fatalities: null, width: -99, efscale: 'UNKNOWN' }));
  assert.deepEqual([survey.ef, survey.inj, survey.fat, survey.widYd], [-1, 0, 0, null]);
});

test('wind damage is left out and listed; it never becomes a tornado', () => {
  const report = createReport();
  assert.deepEqual(readSurveys([surveyFeature({ id: 5, efscale: 'TSTM/Wind' })], report), []);
  assert.deepEqual(ofKind(report, 'excluded').map(({ id }) => id), ['5']);
});

test('unusable surveys are counted and block publishing', () => {
  const twoParts = surveyFeature();
  twoParts.geometry.paths.push(twoParts.geometry.paths[0]);
  const bad = [
    surveyFeature({ id: '1<b>' }), surveyFeature({ efscale: 'EF7' }), surveyFeature({ injuries: 1.5 }),
    surveyFeature({ starttime: null, stormdate: null }), surveyFeature({ path: [[-93.9, 34.1], [-93.8, 34.1]] }),
    { ...surveyFeature(), geometry: null }, twoParts,
  ];
  for (const feature of bad) {
    const report = createReport();
    assert.deepEqual(readSurveys([feature], report), []);
    assert.deepEqual(ofKind(report, 'rejected-row').map(({ blocking }) => blocking), [true], JSON.stringify(feature));
  }
});

test('a tornado takes the line of its survey and keeps its own figures', () => {
  const { tornadoes, unused, report } = attach([tornadoRecord({ ef: 2, inj: 4 })], surveyFeature({ path: LINE, at: '2026-03-07T18:04:00Z' }));
  assert.deepEqual(tornadoes[0].path, LINE);
  assert.equal(tornadoes[0].geom, 'survey');
  assert.deepEqual([tornadoes[0].ef, tornadoes[0].inj], [2, 4]);
  assert.match(tornadoes[0].notes.join(' '), /survey lists this tornado as EF1/);
  assert.deepEqual(unused, []);
  assert.equal(ofKind(report, 'survey-differs').length, 1);
});

test('a survey that agrees leaves no note, and an unrated one is no contradiction', () => {
  assert.deepEqual(attach([tornadoRecord()], surveyFeature({ path: LINE })).tornadoes[0].notes, []);
  assert.deepEqual(attach([tornadoRecord()], surveyFeature({ path: LINE, efscale: 'EFU' })).tornadoes[0].notes, []);
});

test('a line that is near but not the same tornado is not taken', () => {
  const wrong = {
    'too far away': surveyFeature({ path: shifted(LINE, 1.5) }),
    'only the start agrees': surveyFeature({ path: [LINE[0], [34.2, -93.7]] }),
    'only the end agrees': surveyFeature({ path: [[34.2, -94], LINE.at(-1)] }),
    'half a mile off and an hour later': surveyFeature({ path: shifted(LINE, 0.5), at: '2026-03-07T19:00:00Z' }),
    'the same place a week later': surveyFeature({ path: LINE, at: '2026-03-14T18:00:00Z' }),
  };
  for (const [name, feature] of Object.entries(wrong)) {
    const { tornadoes, unused, report } = attach([tornadoRecord()], feature);
    assert.equal(tornadoes[0].geom, 'line', name);
    assert.equal(unused.length, 1, name);
    assert.equal(ofKind(report, 'matched').length, 0, name);
  }
});

test('a survey drawn from end to start is turned around, so the path runs the way the tornado did', () => {
  const { tornadoes } = attach([tornadoRecord()], surveyFeature({ path: LINE.toReversed() }));
  assert.deepEqual(tornadoes[0].path, LINE);
});

test('the same track with a clock error is still found, and the difference is reported', () => {
  const { tornadoes, report } = attach([tornadoRecord()], surveyFeature({ path: LINE, at: '2026-03-07T20:00:00Z' }));
  assert.equal(tornadoes[0].geom, 'survey');
  assert.equal(tornadoes[0].time, '12:00');
  assert.ok(ofKind(report, 'survey-differs')[0].time);
});

test('of several surveys the closest is taken, and none is used twice', () => {
  const second = tornadoRecord({ id: 'spc-20260307-2', sourceId: 'second', path: shifted([LINE[0], LINE[2]], 0.6) });
  const { tornadoes } = attach([tornadoRecord(), second],
    surveyFeature({ id: 1, path: shifted(LINE, 0.6) }), surveyFeature({ id: 2, path: LINE }));
  assert.deepEqual(tornadoes.map(({ path }) => path), [LINE, shifted(LINE, 0.6)]);
});

test('a survey goes to the tornado it fits best, not to the first one within reach', () => {
  const neighbour = tornadoRecord({ id: 'spc-20260307-2', sourceId: 'neighbour', path: shifted([LINE[0], LINE[2]], 0.8) });
  for (const tornadoes of [[neighbour, tornadoRecord()], [tornadoRecord(), neighbour]]) {
    const result = attach(tornadoes, surveyFeature({ path: LINE })).tornadoes;
    assert.deepEqual(result.filter(({ geom }) => geom === 'survey').map(({ id }) => id), ['spc-20260307-1']);
  }
});

test('a track surveyed in two parts gets both lines, in order', () => {
  const first = surveyFeature({ id: 1, path: [[34.1, -93.9], [34.12, -93.85]] });
  const second = surveyFeature({ id: 2, path: [[34.12, -93.85], [34.1, -93.8]], at: '2026-03-07T18:10:00Z' });
  for (const features of [[first, second], [second, first]]) {
    const { tornadoes, unused } = attach([tornadoRecord()], ...features);
    assert.deepEqual([tornadoes[0].path[0], tornadoes[0].path.at(-1)], [[34.1, -93.9], [34.1, -93.8]]);
    assert.deepEqual(unused, []);
  }
});

test('a survey of the first stretch is not put in front of one that covers the whole track', () => {
  // A quarter of a mile, so its end is within reach of the other survey's start.
  const stretch = surveyFeature({ id: 1, path: [LINE[0], [34.1009, -93.8955]] });
  // Drawn by hand, the two starts are a few feet apart, so the stretch begins closer to the listed start.
  const [[lat, lon], ...rest] = LINE;
  const path = [[lat + 0.00001, lon], ...rest];
  const whole = surveyFeature({ id: 2, path });
  for (const features of [[stretch, whole], [whole, stretch]]) {
    const { tornadoes, unused } = attach([tornadoRecord()], ...features);
    assert.deepEqual(tornadoes[0].path, path, 'the path does not run back to its start');
    assert.deepEqual(unused.map(({ objectId }) => objectId), ['1']);
  }
});

test('a short first survey is still joined to one that starts near it, but not in the same place', () => {
  const [[lat, lon], ...rest] = LINE;
  const next = [lat + 0.07 * MILE, lon];
  const first = surveyFeature({ id: 1, path: [LINE[0], next] });
  const second = surveyFeature({ id: 2, path: [next, ...rest], at: '2026-03-07T18:01:00Z' });
  const { tornadoes, unused } = attach([tornadoRecord()], first, second);
  assert.deepEqual(tornadoes[0].path[0], LINE[0], 'the first survey is part of the path');
  assert.deepEqual(unused, []);
});

test('a tornado listed by NCEI that began in Oklahoma takes the survey of the whole track', () => {
  const rows = [
    nceiRow({ EVENT_ID: '1', STATE: 'OKLAHOMA', CZ_FIPS: '1', BEGIN_LON: '-94.1', END_LON: '-94', END_DATE_TIME: '07-MAR-26 12:05:00' }),
    nceiRow({ EVENT_ID: '2', BEGIN_LON: '-94', END_LON: '-93.9', BEGIN_DATE_TIME: '07-MAR-26 12:05:00', END_DATE_TIME: '07-MAR-26 12:10:00' }),
  ];
  const listed = readRoster(csvOf(rows), createReport()).tornadoes;
  const path = [[34.1, -94.1], [34.12, -94.02], [34.1, -93.9]];
  const { tornadoes, unused } = attach(listed, surveyFeature({ path }));
  assert.deepEqual(tornadoes[0].path, path);
  assert.equal(tornadoes[0].startState, 'OK');
  assert.ok(tornadoes[0].ar);
  assert.deepEqual(unused, []);
});

test('a surveyed tornado nobody lists that began in Oklahoma has no Arkansas share', () => {
  const { stateLookup } = createWorld();
  const [survey] = read(surveyFeature({ id: 77, at: '2026-12-06T06:25:01Z', path: [[34.1, -94.1], [34.1, -93.9]], injuries: 36 }));
  const tornado = surveyToTornado(survey, stateLookup);
  assert.deepEqual([tornado.id, tornado.source, tornado.prelim], ['dat-77', 'dat', true]);
  assert.deepEqual([tornado.date, tornado.time], ['2026-12-06', '00:25']);
  assert.deepEqual([tornado.startState, tornado.multiState, tornado.ar, tornado.inj], ['OK', true, null, 36]);
  assert.throws(() => surveyToTornado({ ...survey, path: [[40, -80], [34.1, -93.9]] }, stateLookup), /starts outside/);
});

test('a surveyed tornado that never left Arkansas is single-state', () => {
  const { stateLookup } = createWorld();
  const [survey] = read(surveyFeature({ path: LINE }));
  const tornado = surveyToTornado(survey, stateLookup);
  assert.equal(tornado.multiState, false);
  assert.equal('ar' in tornado, false);
});

// --- What happens to surveys no listed tornado fits ----------------------------

function draw({ listed = [], features, filed = [], until = Date.UTC(2026, 11, 23, 18), countyRows = [] }) {
  const report = createReport();
  const tornadoes = drawTracks(
    { listed, surveys: read(...features), countyRows, filed: new Set(filed), until }, createWorld(), report);
  return { tornadoes, report };
}

test('an unlisted survey is a new tornado only while its office has not filed that month', () => {
  const features = [surveyFeature({ id: 9, path: LINE })];
  assert.deepEqual(draw({ features }).tornadoes.map(({ id }) => id), ['dat-9']);
  assert.deepEqual(draw({ features, filed: [filingKey('SHV', '202603')] }).tornadoes.map(({ id }) => id), ['dat-9']);

  const { tornadoes, report } = draw({ features, filed: [filingKey('LZK', '202603')] });
  assert.deepEqual(tornadoes, []);
  assert.deepEqual(ofKind(report, 'survey-not-listed').map(({ id }) => id), ['9']);
});

test('a matched survey does not also become a second tornado', () => {
  const { tornadoes } = draw({ listed: [tornadoRecord()], features: [surveyFeature({ path: LINE })] });
  assert.deepEqual(tornadoes.map(({ id, geom }) => [id, geom]), [['spc-20260307-1', 'survey']]);
});

test('surveys outside Arkansas or after the night are not added', () => {
  const features = [
    surveyFeature({ id: 1, path: [[34.1, -94.5], [34.1, -94.2]] }), surveyFeature({ id: 2, path: LINE, at: '2026-12-23T18:00:00Z' }),
    surveyFeature({ id: 3, path: LINE, at: '2026-12-23T17:59:00Z' }),
  ];
  assert.deepEqual(draw({ features }).tornadoes.map(({ id }) => id), ['dat-3']);
});

test('a survey that only clips Arkansas between two outside points is still added', () => {
  const features = [surveyFeature({ id: 4, path: [[33.95, -94.05], [34.05, -93.98], [34.05, -94.05]] })];
  const { tornadoes } = draw({ features });
  assert.deepEqual(tornadoes.map(({ id, multiState }) => [id, multiState]), [['dat-4', true]]);
});

test('published points have four decimals and no repeats, and a single place is a point', () => {
  const path = [[34.10001, -93.90001], [34.10002, -93.90002], [34.123456, -93.85]];
  assert.deepEqual(draw({ features: [surveyFeature({ path })] }).tornadoes[0].path, [[34.1, -93.9], [34.1235, -93.85]]);
  const [point] = draw({ listed: [tornadoRecord({ path: [[34.1, -93.9], [34.10001, -93.9]] })], features: [] }).tornadoes;
  assert.deepEqual([point.path.length, point.geom], [1, 'point']);
});
