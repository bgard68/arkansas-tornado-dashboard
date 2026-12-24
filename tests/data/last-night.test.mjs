import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readReports, readTornadoWarnings } from '../../scripts/lib/iem.mjs';
import { createReport } from '../../scripts/lib/report.mjs';
import { reportsWithoutTrack, summariseNight, tracksWithoutReport } from '../../scripts/lib/storm-reports.mjs';
import { readSurveys } from '../../scripts/lib/surveys.mjs';
import { windowForNight } from '../../scripts/lib/time.mjs';
import { drawTracks } from '../../scripts/lib/tracks.mjs';
import { arkansasCountiesInWarning } from '../../scripts/lib/ugc.mjs';
import { ofKind, surveyFeature, tornadoRecord } from './helpers/fixtures.mjs';
import { createWorld } from './helpers/world.mjs';

const { night } = windowForNight('2026-12-22');

const reportFeature = (changes = {}) => ({ properties: {
  st: 'AR', valid: '2026-12-23T05:38:00Z', type: 'T', typetext: 'TORNADO', city: '2 E Town', county: 'First',
  lat: 34.1, lon: -93.9, source: 'Trained Spotter', remark: 'Seen.', ...changes,
} });

const PRODUCT = '202612230537-KLZK-WFUS54-TORLZK';
const warningFeature = (changes = {}) => ({
  properties: {
    phenomena: 'TO', significance: 'W', status: 'NEW', wfo: 'LZK', eventid: 48, issue: '2026-12-23T05:37:00Z',
    expire: '2026-12-23T06:15:00Z', tornadotag: 'RADAR INDICATED', product_id: PRODUCT, ...changes,
  },
  geometry: { type: 'MultiPolygon', coordinates: [[[[-93.9, 34.1], [-93.7, 34.1], [-93.7, 34.3], [-93.9, 34.1]]]] },
});
const warningText = (codes) => `WFUS54 KLZK 230537\nTORLZK\n${codes}-230615-\n/O.NEW.KLZK.TO.W.0048.261223T0537Z-261223T0615Z/\n`;
const readWarnings = (features, codes = 'ARC071-101') => readTornadoWarnings(features, new Map([[PRODUCT, warningText(codes)]]));

function summary({ tornadoes = [], reports = [], warnings = [] }) {
  return summariseNight({
    night, checkedAt: '2026-12-23T23:00:00Z', tornadoes, reports: readReports(reports), warnings: readWarnings(warnings),
  });
}

// --- What counts as a tornado ---------------------------------------------------

test('warnings and tornado reports are shown but never counted as tornadoes', () => {
  const result = summary({ reports: [reportFeature(), reportFeature({ city: 'Other' })], warnings: [warningFeature()] });
  assert.equal(result.confirmedTornadoes, 0);
  assert.equal(result.reports.length, 2);
  assert.equal(result.warnings.length, 1);
  assert.deepEqual([result.nightOf, result.windowStart, result.windowEnd],
    ['2026-12-22', '2026-12-22T18:00:00Z', '2026-12-23T18:00:00Z']);
});

test('only tornadoes and reports from noon to noon CST belong to the night', () => {
  const at = (iso) => tornadoRecord({ epoch: Date.parse(iso) });
  const times = ['2026-12-22T17:59:59Z', '2026-12-22T18:00:00Z', '2026-12-23T17:59:59Z', '2026-12-23T18:00:00Z'];
  const result = summary({ tornadoes: times.map(at), reports: times.map((valid) => reportFeature({ valid })) });
  assert.equal(result.confirmedTornadoes, 2);
  assert.deepEqual(result.reports.map(({ time }) => time), ['2026-12-22T18:00:00Z', '2026-12-23T17:59:59Z']);
});

test('once a survey of last night arrives, a refresh counts it', () => {
  const refresh = (...features) => {
    const report = createReport();
    const tornadoes = drawTracks({
      listed: [], surveys: readSurveys(features, report), countyRows: [], filed: new Set(['LZK 202608']), until: night.end,
    }, createWorld(), report);
    return summary({ tornadoes, reports: [reportFeature()], warnings: [warningFeature()] }).confirmedTornadoes;
  };
  assert.equal(refresh(), 0);
  assert.equal(refresh(surveyFeature({ at: '2026-12-23T05:40:00Z' })), 1);
  assert.equal(refresh(surveyFeature({ at: '2026-12-23T05:40:00Z', efscale: 'TSTM/Wind' })), 0);
});

// --- Storm reports ---------------------------------------------------------------

test('only Arkansas reports are read, in time order, as plain text', () => {
  const reports = readReports([
    reportFeature({ city: 'Later\u001b[31m\nline' }), reportFeature({ st: 'TX' }),
    reportFeature({ valid: '2026-12-23T01:00:00Z', city: 'Earlier', type: 'D', typetext: 'TSTM WND DMG', remark: null }),
  ]);
  assert.deepEqual(reports.map(({ place }) => place), ['Earlier', 'Later [31m line']);
  assert.deepEqual(reports.map(({ isTornado }) => isTornado), [false, true]);
  assert.equal(reports[0].remark, '');
  assert.equal(readReports([reportFeature({ typetext: '' })])[0].type, 'NOT STATED');
});

test('a report with a bad time or place stops the build', () => {
  for (const bad of [{ valid: '2026-12-23 05:38' }, { valid: null }, { lat: null }, { lon: 93.9 }]) {
    assert.throws(() => readReports([reportFeature(bad)]), RangeError, JSON.stringify(bad));
  }
});

test('a tornado report without a track nearby in time and place is listed for review', () => {
  const list = (changes) => {
    const report = createReport();
    const track = tornadoRecord({ date: '2026-12-22', time: '23:40' });
    reportsWithoutTrack(readReports([reportFeature(changes)]), [track], report);
    return ofKind(report, 'report-without-track').length;
  };
  assert.equal(list({}), 0);
  assert.equal(list({ valid: '2026-12-23T07:00:00Z' }), 1, 'an hour later');
  assert.equal(list({ lat: 34.3 }), 1, '14 miles away');
  assert.equal(list({ lat: 34.3, type: 'G' }), 0, 'not a tornado report');
});

test('a track nobody reported is listed too', () => {
  const report = createReport();
  const track = tornadoRecord({ date: '2026-12-22', time: '23:40' });
  tracksWithoutReport(readReports([reportFeature({ type: 'G' })]), [track], report);
  assert.equal(ofKind(report, 'track-without-report').length, 1);
  tracksWithoutReport(readReports([reportFeature()]), [track], report);
  assert.equal(ofKind(report, 'track-without-report').length, 1);
});

// --- Warnings ---------------------------------------------------------------------

test('a warning carries the counties NWS named, not those its outline happens to touch', () => {
  const [warning] = readWarnings([warningFeature()]);
  assert.deepEqual(warning.counties, ['05071', '05101']);
  assert.deepEqual(
    [warning.id, warning.office, warning.eventId, warning.issued, warning.expires, warning.basis],
    ['LZK.TO.W.0048', 'LZK', 48, '2026-12-23T05:37:00Z', '2026-12-23T06:15:00Z', 'RADAR INDICATED'],
  );
  assert.deepEqual(warning.polygons[0][0][0], [34.1, -93.9]);
});

test('a warning that names no Arkansas county is left out, even if its outline enters the state', () => {
  assert.deepEqual(readWarnings([warningFeature()], 'OKC001-135'), []);
});

test('updates, watches and other hazards are not new tornado warnings', () => {
  for (const other of [{ status: 'CON' }, { phenomena: 'SV' }, { significance: 'A' }]) {
    assert.deepEqual(readWarnings([warningFeature(other)]), [], JSON.stringify(other));
  }
});

test('a warning without its official text, or with bad fields, stops the build', () => {
  assert.throws(() => readTornadoWarnings([warningFeature()], new Map()), /county line/);
  for (const bad of [{ wfo: 'XXX' }, { eventid: 0 }, { issue: 'now' }, { expire: null }]) {
    assert.throws(() => readWarnings([warningFeature(bad)]), undefined, JSON.stringify(bad));
  }
  assert.throws(() => readWarnings([{ ...warningFeature(), geometry: { type: 'Point', coordinates: [-93, 34] } }]), /geometry/);
});

test('a blank basis is shown as not stated', () => {
  assert.equal(readWarnings([warningFeature({ tornadotag: null })])[0].basis, 'NOT STATED');
});

test('county lines are read with several states, ranges and line breaks', () => {
  const read = (codes) => arkansasCountiesInWarning(warningText(codes));
  assert.deepEqual(read('ARC071-101'), ['05071', '05101']);
  assert.deepEqual(read('OKC001-135-ARC033-047'), ['05033', '05047']);
  assert.deepEqual(read('ARC033-047-OKC001-135'), ['05033', '05047'], 'Oklahoma\'s numbers must not become Arkansas\'s');
  assert.deepEqual(read('ARC001>007-143'), ['05001', '05003', '05005', '05007', '05143']);
  assert.deepEqual(read('ARC001-003-\nOKC001-\nARC005'), ['05001', '05003', '05005']);
  assert.deepEqual(arkansasCountiesInWarning(warningText('ARC071-101').replaceAll('\n', '\r\n')), ['05071', '05101']);
  assert.throws(() => read('ARC071-1O1'), /county/i);
});
