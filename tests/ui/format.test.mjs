import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core, sampleData } from './helpers/load-core.mjs';

const tornado = (id) => sampleData().tornadoes.find((row) => row.id === id);

test('ratings, sizes and counts are written plainly', () => {
  assert.equal(Core.efLabel(-1), 'Unknown');
  assert.equal(Core.efLabel(0), 'EF0');
  assert.equal(Core.formatLength(5.41), '5.41 mi');
  assert.equal(Core.formatLength(0), 'Not recorded');
  assert.equal(Core.formatWidth(1320), '1,320 yd');
  assert.equal(Core.plural(1, 'death'), '1 death');
  assert.equal(Core.plural(1200, 'injury', 'injuries'), '1,200 injuries');
});

test('stored times are CST and shown on a 12-hour clock', () => {
  assert.equal(Core.formatTime('00:05'), '12:05 AM CST');
  assert.equal(Core.formatTime('12:00'), '12:00 PM CST');
  assert.equal(Core.formatTime('23:59'), '11:59 PM CST');
  assert.equal(Core.formatTime(null), 'Time not recorded');
});

test('UTC instants become CST, with no daylight time in summer', () => {
  assert.equal(Core.formatInstantCst('2026-12-23T05:38:00Z'), 'Dec 22, 2026, 11:38 PM CST');
  assert.equal(Core.formatInstantCst('2026-07-01T06:00:00Z'), 'Jul 1, 2026, 12:00 AM CST');
});

test('a figure names both parts only when Arkansas and the whole track differ', () => {
  assert.equal(Core.describeShare(tornado('split-known'), 'fat', Core.formatNumber), '2 in Arkansas, 8 on the whole track');
  assert.equal(Core.describeShare(tornado('split-known'), 'ef', Core.efLabel), 'EF2 in Arkansas, EF4 on the whole track');
  assert.equal(Core.describeShare(tornado('clark-ef4'), 'fat', Core.formatNumber), '6');
  const same = tornado('split-known');
  same.ar.fat = same.fat;
  assert.equal(Core.describeShare(same, 'fat', Core.formatNumber), '8');
});

test('without a split the whole-track figure is given; the panel says so once', () => {
  assert.equal(Core.describeShare(tornado('split-unknown'), 'fat', Core.formatNumber), '1');
});

test('data age is counted in whole days and never negative', () => {
  const now = Date.parse('2026-12-30T17:00:00Z');
  assert.equal(Core.wholeDaysBetween('2026-12-23T18:00:00Z', now), 6);
  assert.equal(Core.wholeDaysBetween('2026-12-31T00:00:00Z', now), 0);
});

test('ratings read F before February 1, 2007 and EF from then on', () => {
  assert.equal(Core.ratingLabel(4, '2007-01-31'), 'F4');
  assert.equal(Core.ratingLabel(4, '2007-02-01'), 'EF4');
  assert.equal(Core.ratingLabel(-1, '1980-05-01'), 'Unknown');
});

test('a width that was not recorded never reads as zero', () => {
  assert.equal(Core.formatWidth(null), 'Not recorded');
  const split = tornado('split-known');
  split.ar.widYd = null;
  assert.equal(Core.describeShare(split, 'widYd', Core.formatWidth), 'Not recorded in Arkansas, 700 yd on the whole track');
});

test('stronger paths are never thinner, at every zoom', () => {
  for (const zoom of [5, 7, 9, 12]) {
    const widths = Core.EF_LEVELS.map((ef) => Core.pathWidth(ef, Core.zoomTier(zoom)));
    assert.deepEqual(widths, [...widths].sort((a, b) => a - b));
  }
  assert.deepEqual([6.5, 6.75, 8.5, 10.5].map(Core.zoomTier), [0, 1, 2, 3]);
  assert.equal(Core.pathWidth(4), 4.5);
});
