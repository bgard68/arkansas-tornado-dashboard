import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cstToEpoch, epochToCst, isoSeconds, minutesBetween, nceiToEpoch, windowForNight } from '../../scripts/lib/time.mjs';

const cst = (utc) => epochToCst(Date.parse(utc));

test('UTC becomes CST across midnight, month, year and leap-day ends', () => {
  assert.deepEqual(cst('2026-12-06T06:25:01Z'), { date: '2026-12-06', time: '00:25' });
  assert.deepEqual(cst('2026-12-06T05:59:59Z'), { date: '2026-12-05', time: '23:59' });
  assert.deepEqual(cst('2026-12-06T06:00:00Z'), { date: '2026-12-06', time: '00:00' });
  assert.deepEqual(cst('2026-05-01T03:00:00Z'), { date: '2026-04-30', time: '21:00' });
  assert.deepEqual(cst('2027-01-01T05:59:00Z'), { date: '2026-12-31', time: '23:59' });
  assert.deepEqual(cst('2027-01-01T06:00:00Z'), { date: '2027-01-01', time: '00:00' });
  assert.deepEqual(cst('2024-03-01T05:00:00Z'), { date: '2024-02-29', time: '23:00' });
});

test('summer times stay on standard time, as the sources record them', () => {
  assert.deepEqual(cst('2026-07-04T18:00:00Z'), { date: '2026-07-04', time: '12:00' });
  assert.equal(cstToEpoch('2026-07-04', '12:00'), Date.UTC(2026, 6, 4, 18));
});

test('CST times convert there and back', () => {
  for (const [date, time] of [['1999-12-31', '23:59'], ['2000-02-29', '00:00'], ['2026-03-08', '02:30']]) {
    assert.deepEqual(epochToCst(cstToEpoch(date, time)), { date, time });
  }
});

test('dates and times that do not exist are not accepted', () => {
  const bad = [['2026-02-30', '12:00'], ['2025-02-29', '12:00'], ['2026-13-01', '12:00'], ['2026-1-1', '12:00'],
    ['2026-01-01', '24:00'], ['2026-01-01', '12:60'], ['2026-01-01', ''], ['', '12:00']];
  for (const [date, time] of bad) assert.ok(Number.isNaN(cstToEpoch(date, time)), `${date} ${time}`);
});

test('NCEI times are read with the right century and rejected when malformed', () => {
  assert.equal(nceiToEpoch('07-MAR-26 05:37:00'), Date.UTC(2026, 2, 7, 11, 37));
  assert.equal(nceiToEpoch('31-DEC-99 23:30:00'), Date.UTC(2000, 0, 1, 5, 30));
  assert.equal(nceiToEpoch('01-JAN-77 00:00:00'), Date.UTC(1977, 0, 1, 6));
  for (const bad of ['', '07-XXX-26 05:37:00', '31-FEB-26 05:37:00', '07-MAR-26 25:00:00', '2026-03-07 05:37']) {
    assert.ok(Number.isNaN(nceiToEpoch(bad)), bad);
  }
});

test('gaps in minutes ignore the order, and times print without fractions', () => {
  assert.equal(minutesBetween(0, 90_000), 1.5);
  assert.equal(minutesBetween(90_000, 0), 1.5);
  assert.equal(isoSeconds(Date.UTC(2026, 11, 22, 18)), '2026-12-22T18:00:00Z');
});

test('a night runs from noon to noon CST and ends a window of exactly 50 calendar years', () => {
  const { data, night } = windowForNight('2026-12-22');
  assert.deepEqual(data, { startYear: 1977, endYear: 2026, start: '1977-01-01', end: '2026-12-23' });
  assert.equal(data.endYear - data.startYear + 1, 50);
  assert.deepEqual(night, { nightOf: '2026-12-22', start: Date.UTC(2026, 11, 22, 18), end: Date.UTC(2026, 11, 23, 18) });
});

test('a night that ends in 2027 stops with a message that says what to do', () => {
  for (const night of ['2026-12-31', '2027-01-01', '2027-05-10']) {
    assert.throws(() => windowForNight(night), (error) => {
      assert.match(error.message, new RegExp(night));
      assert.match(error.message, /2027/);
      assert.match(error.message, /SPC_LAST_YEAR/);
      assert.match(error.message, /docs\/DATA\.md/);
      return true;
    }, night);
  }
  assert.equal(windowForNight('2026-12-30').data.end, '2026-12-31');
});

test('a night that is not a calendar date is refused', () => {
  for (const bad of ['2026-02-30', 'yesterday', '', '2026-12-22T00:00']) {
    assert.throws(() => windowForNight(bad), /Not a calendar date/, bad);
  }
});
