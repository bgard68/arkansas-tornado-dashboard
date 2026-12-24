import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arkansasCounty, checkedCount, checkedId, checkedLat, checkedLon, checkedNumber, cleanText, parseRating, stateFromFips, stateFromName } from '../../scripts/lib/codes.mjs';
import { combineImpacts, readImpact } from '../../scripts/lib/impact.mjs';

test('county numbers become five-digit codes, and 0 means no county', () => {
  assert.equal(arkansasCounty('1'), '05001');
  assert.equal(arkansasCounty('149'), '05149');
  assert.equal(arkansasCounty('0'), null);
  for (const bad of ['2', '151', '-1', 'x', '', '7.5']) assert.throws(() => arkansasCounty(bad), RangeError, bad);
});

test('ratings from every source and era are read, and unknown is -1, not 0', () => {
  const cases = { EF3: 3, F3: 3, 3: 3, EF0: 0, 0: 0, EF5: 5, '-9': -1, EFU: -1, UNKNOWN: -1 };
  for (const [text, rating] of Object.entries(cases)) assert.equal(parseRating(text), rating, text);
  for (const bad of ['', 'EF6', 'EF', '-1', '33', 'TSTM/Wind', null]) assert.throws(() => parseRating(bad), RangeError, String(bad));
});

test('a blank or non-numeric value is never read as zero', () => {
  for (const bad of ['', '  ', null, undefined, 'x', 'NaN', 'Infinity', '1e999']) {
    assert.throws(() => checkedNumber(bad, 0, 10, 'Value'), RangeError, String(bad));
  }
  assert.equal(checkedNumber(' 7.5 ', 0, 10, 'Value'), 7.5);
  assert.throws(() => checkedNumber('10.1', 0, 10, 'Value'), RangeError);
  assert.throws(() => checkedCount('1.5', 10, 'Deaths'), RangeError);
});

test('swapped or missing coordinates are rejected', () => {
  assert.throws(() => checkedLat('-92.3'), RangeError);
  assert.throws(() => checkedLon('34.7'), RangeError);
  assert.throws(() => checkedLat('0'), RangeError);
  assert.throws(() => checkedLon('0'), RangeError);
});

test('record numbers that could carry markup or control characters are malformed', () => {
  assert.equal(checkedId(2841175, /^\d{1,12}$/, 'Number'), '2841175');
  for (const bad of ['', '12 3', '1<script>', '12\n', '1\u001b[31m', '1234567890123', null, undefined]) {
    assert.throws(() => checkedId(bad, /^\d{1,12}$/, 'Number'), /Number is malformed/, String(bad));
  }
});

test('text from a source becomes one plain line of limited length', () => {
  assert.equal(cleanText(' one\r\ntwo\u0007\u2028three\u0085four\u001b[31m ', 60), 'one two three four [31m');
  assert.equal(cleanText('x'.repeat(100), 10), 'x'.repeat(10));
  assert.equal(cleanText(null, 10), '');
});

test('only Arkansas and its six neighbours are known states', () => {
  assert.equal(stateFromFips('05'), 'AR');
  assert.equal(stateFromName('OKLAHOMA'), 'OK');
  assert.equal(stateFromFips('20'), null);
  assert.equal(stateFromName('KANSAS'), null);
});

test('width 0 means not recorded, but 0 miles and 0 deaths are real', () => {
  const impact = readImpact({ rating: '1', inj: '0', fat: '0', lenMi: '0', widYd: '0' });
  assert.deepEqual(impact, { ef: 1, inj: 0, fat: 0, lenMi: 0, widYd: null });
});

test('impossible figures are rejected', () => {
  const good = { rating: '1', inj: '0', fat: '0', lenMi: '1', widYd: '10' };
  for (const change of [{ inj: '-1' }, { fat: '2.5' }, { lenMi: '-3' }, { widYd: '99999' }, { fat: '' }, { widYd: '-1' }]) {
    assert.throws(() => readImpact({ ...good, ...change }), RangeError, JSON.stringify(change));
  }
});

test('parts of a track add up: casualties and miles are summed, rating and width are the highest', () => {
  const parts = [
    { ef: 1, inj: 2, fat: 1, lenMi: 1.1, widYd: 300 },
    { ef: 3, inj: 5, fat: 0, lenMi: 2.2, widYd: null },
    { ef: -1, inj: 0, fat: 2, lenMi: 0.3, widYd: 50 },
  ];
  assert.deepEqual(combineImpacts(parts), { ef: 3, inj: 7, fat: 3, lenMi: 3.6, widYd: 300 });
  assert.equal(combineImpacts([{ ef: -1, inj: 0, fat: 0, lenMi: 1, widYd: null }]).widYd, null);
});
