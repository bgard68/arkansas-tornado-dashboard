// Finding the nearest of many lines to a point through a grid of squares: the same answer as
// measuring every line, for anything near, and an honest count of the work.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { METRES_PER_UNIT } from '../../scripts/lib/road-measure.mjs';
import { indexLines, SURE_WITHIN_METRES } from '../../scripts/lib/near-lines.mjs';
import { eastMetresPerUnit, lineMetres, metresAlong, metresBetween } from '../../scripts/lib/road-measure.mjs';
import { workLimit } from '../../scripts/lib/work-limit.mjs';

const anyWork = () => workLimit(100_000_000, 'This test');
/** A line straight north through Little Rock, 1,000 ten-thousandths of a degree long. */
const NORTHWARD = [[347_000, -923_000], [348_000, -923_000]];

/** The same numbers on every run, so a failure can be repeated. */
function numbersFrom(seed) {
  let state = seed;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return state / 4_294_967_296;
  };
}

/** Metres from a point to the nearest of the lines, measuring every stretch of every line. */
function measuredOneByOne([lat, lon], lines) {
  const east = eastMetresPerUnit(lat);
  let nearest = Infinity;
  for (const line of lines) {
    for (let index = 1; index < line.length; index += 1) {
      const [ax, ay] = [(line[index - 1][1] - lon) * east, (line[index - 1][0] - lat) * METRES_PER_UNIT];
      const [bx, by] = [(line[index][1] - lon) * east, (line[index][0] - lat) * METRES_PER_UNIT];
      const [dx, dy] = [bx - ax, by - ay];
      const along = dx === 0 && dy === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy)));
      nearest = Math.min(nearest, Math.hypot(ax + along * dx, ay + along * dy));
    }
  }
  return nearest;
}

test('lengths are in metres: 11.132 to a ten-thousandth of a degree north, less to the east', () => {
  assert.equal(METRES_PER_UNIT, 11.132);
  assert.ok(Math.abs(metresBetween(...NORTHWARD) - 11_132) < 1e-6);
  // At 60 degrees north a degree of longitude is half as long as at the equator.
  assert.ok(Math.abs(eastMetresPerUnit(600_000) - 5.566) < 1e-9);
  assert.ok(Math.abs(metresBetween([600_000, 0], [600_000, 1_000]) - 5_566) < 1e-6);
  assert.deepEqual(metresAlong([[0, 0], [100, 0], [100, 0], [300, 0]]).map(Math.round), [0, 1_113, 1_113, 3_340]);
  assert.equal(Math.round(lineMetres([[0, 0], [100, 0], [300, 0]])), 3_340);
});

test('the nearest place on a line is found with its distance', () => {
  const { nearest } = indexLines([NORTHWARD], anyWork());
  // Eleven units east of the line, at 34.75 degrees north: 100.6 metres.
  const beside = nearest([347_500, -922_989]);
  assert.ok(Math.abs(beside.metres - 11 * eastMetresPerUnit(347_500)) < 1e-6, String(beside.metres));
  assert.deepEqual(beside.point, [347_500, -923_000]);
  // Beyond the end of the line, the end is the nearest place.
  const beyond = nearest([348_010, -923_000]);
  assert.ok(Math.abs(beyond.metres - 111.32) < 1e-6);
  assert.deepEqual(beyond.point, [348_000, -923_000]);
  assert.deepEqual(nearest([347_250, -923_000]), { metres: 0, point: [347_250, -923_000] });
});

test('with no line anywhere near, nothing is found', () => {
  assert.deepEqual(indexLines([], anyWork()).nearest([347_000, -923_000]), { metres: Infinity, point: null });
  assert.deepEqual(indexLines([NORTHWARD], anyWork()).nearest([347_500, -920_000]), { metres: Infinity, point: null });
});

test('whatever lies within reach is found, exactly as if every line had been measured', () => {
  const random = numbersFrom(5);
  const whole = (low, high) => low + Math.floor(random() * (high - low + 1));
  // Lines of a few stretches each, short and long, in a patch of about fifty kilometres.
  const lines = Array.from({ length: 300 }, () => {
    let [lat, lon] = [whole(330_000, 335_000), whole(-925_000, -920_000)];
    const reach = [5, 80, 900][whole(0, 2)];
    return Array.from({ length: whole(2, 6) }, () => {
      [lat, lon] = [lat + whole(-reach, reach), lon + whole(-reach, reach)];
      return [lat, lon];
    });
  });
  const { nearest } = indexLines(lines, anyWork());
  let within = 0;
  for (let round = 0; round < 2_000; round += 1) {
    const point = [whole(329_000, 336_000) + random(), whole(-926_000, -919_000) + random()];
    const [found, measured] = [nearest(point).metres, measuredOneByOne(point, lines)];
    if (measured <= SURE_WITHIN_METRES) {
      within += 1;
      assert.ok(Math.abs(found - measured) < 1e-6, `${point}: ${found} and not ${measured}`);
    } else {
      assert.ok(found >= measured - 1e-6, `${point}: ${found} is nearer than the nearest, ${measured}`);
    }
  }
  assert.ok(within > 500, `${within} points within reach`);
});

test('filing a stretch costs a step for each square it may cross, and measuring a step for each stretch looked at', () => {
  // One stretch inside one square, then nine squares looked at, one of which holds it.
  const short = workLimit(100, 'This test');
  const index = indexLines([[[347_010, -922_990], [347_020, -922_980]]], short);
  assert.equal(short.steps(), 1);
  index.nearest([347_015, -922_985]);
  assert.equal(short.steps(), 2);
  // A stretch across three squares north to south and two west to east: six squares.
  const wide = workLimit(100, 'This test');
  indexLines([[[347_050, -922_950], [347_250, -922_850]]], wide);
  assert.equal(wide.steps(), 6);
});

test('a stretch drawn across the whole region is stopped by the limit, not filed under millions of squares', () => {
  const across = [[[250_000, -1_075_000], [415_000, -810_000]]];
  assert.throws(() => indexLines(across, workLimit(1_000_000, 'These route numbers')), { message: 'These route numbers would take more than 1000000 steps of work, which no real roads come near' });
});
