import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core, idsOf, sampleData } from './helpers/load-core.mjs';

const MORNING_AFTER = Date.parse('2026-12-23T18:00:00Z');

function describe(change = () => {}, now = MORNING_AFTER) {
  const data = sampleData();
  change(data);
  return Core.describeLastNight(data.lastNight, data.tornadoes, Core.buildPlaceIndex(data), now);
}

function addTornado(data, changes) {
  data.tornadoes.push({ ...data.tornadoes[5], id: 'last-night', date: '2026-12-22', year: 2026, month: 12, time: '23:30', ...changes });
}

test('with none confirmed it says so, with the check time in CST', () => {
  const { headline, sentences, confirmed } = describe();
  assert.equal(headline, 'No confirmed Arkansas tornado');
  assert.equal(sentences[0], 'As of Dec 23, 2026, 11:45 AM CST. Damage surveys can still add one in the coming days.');
  assert.deepEqual(confirmed, []);
});

test('warnings are described as warnings and never as tornadoes', () => {
  const { sentences, warnings } = describe();
  assert.equal(sentences[1], '2 tornado warnings touched Arkansas. A warned area is not a confirmed path.');
  assert.deepEqual(warnings.map(({ counties, times, basis }) => [counties, times, basis]), [
    ['Johnson County', 'Dec 22, 2026, 8:44 PM to 9:15 PM CST', 'Radar indicated, NWS Tulsa'],
    ['Pulaski County', 'Dec 22, 2026, 11:50 PM to Dec 23, 2026, 12:30 AM CST', 'Radar indicated, NWS Little Rock'],
  ]);
});

test('no warnings and one warning both read correctly', () => {
  assert.equal(describe((data) => { data.lastNight.warnings = []; }).sentences[1], 'No tornado warning touched Arkansas.');
  assert.match(describe((data) => { data.lastNight.warnings.pop(); }).sentences[1], /^1 tornado warning touched/);
});

test('a confirmed tornado with a path is counted and listed', () => {
  const { headline, sentences, confirmed } = describe((data) => {
    data.lastNight.confirmedTornadoes = 1;
    addTornado(data, {});
  });
  assert.equal(headline, '1 confirmed Arkansas tornado');
  assert.equal(sentences[0], 'As of Dec 23, 2026, 11:45 AM CST. Ratings and paths are preliminary.');
  assert.deepEqual(idsOf(confirmed), ['last-night']);
});

test('confirmed tornadoes without a published path are not claimed to be on the map', () => {
  const noPath = describe((data) => { data.lastNight.confirmedTornadoes = 2; });
  assert.equal(noPath.headline, '2 confirmed Arkansas tornadoes');
  assert.equal(noPath.sentences[0], 'As of Dec 23, 2026, 11:45 AM CST. No path has been published yet, so none is drawn on the map.');
  const onePath = describe((data) => {
    data.lastNight.confirmedTornadoes = 2;
    addTornado(data, {});
  });
  assert.match(onePath.sentences[0], /CST[.] 1 of 2 have a path on the map so far[.]$/);
});

test('only tornadoes inside the night window are listed, using CST times', () => {
  const listed = (changes) => idsOf(describe((data) => {
    data.lastNight.confirmedTornadoes = 1;
    addTornado(data, changes);
  }).confirmed);
  assert.deepEqual(listed({ date: '2026-12-23', time: '02:00' }), ['last-night']);
  assert.deepEqual(listed({ date: '2026-12-22', time: '11:59' }), []); // one minute before the window opens
  assert.deepEqual(listed({ date: '2026-12-22', time: '12:00' }), ['last-night']); // the window's first minute
  assert.deepEqual(listed({ date: '2026-12-23', time: '12:00' }), []); // its end belongs to the next night
  assert.deepEqual(listed({ date: '2026-12-22', time: null }), ['last-night']);
});

test('the title only says last night when it was last night', () => {
  assert.equal(describe().title, 'Last night (December 22-23, 2026)');
  const twoDaysLater = Date.parse('2026-12-25T18:00:00Z');
  assert.equal(describe(undefined, twoDaysLater).title, 'Night of December 22-23, 2026');
});

test('nights that cross a month or a year are written out', () => {
  const titleFor = (nightOf) => describe((data) => { data.lastNight.nightOf = nightOf; }).title;
  assert.equal(titleFor('2026-11-30'), 'Night of November 30 to December 1, 2026');
  assert.equal(titleFor('2026-12-31'), 'Night of December 31, 2026 to January 1, 2027');
});

test('storm reports keep their type, place, time and remark', () => {
  assert.deepEqual(describe().reports, [
    { title: 'Thunderstorm wind damage, 2 E Sampleton, Johnson County', time: 'Dec 22, 2026, 11:38 PM CST', remark: 'Trees down.' },
  ]);
});

test('an office or report type the page does not know is shown as it came', () => {
  const { warnings, reports } = describe((data) => {
    data.lastNight.warnings[0].office = 'XYZ';
    data.lastNight.reports[0].type = 'HAIL';
  });
  assert.match(warnings[1].basis, /NWS XYZ$/);
  assert.match(reports[0].title, /^Hail, /);
});
