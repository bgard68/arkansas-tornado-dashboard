// Checks the roads files in assets/data/ themselves, one per state, Arkansas included.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import '../../assets/js/roads.js';
import { ROADS } from '../../scripts/lib/config.mjs';
import { ROAD_CLASS_IDS } from '../../scripts/lib/road-classes.mjs';
import { roadArchive } from '../../scripts/lib/road-source.mjs';
import { deserializeRoads, serializeRoads } from '../../scripts/lib/roads.mjs';
import { STATE_CODES, stateProfile } from '../../scripts/lib/states.mjs';

const Core = globalThis.TornadoCore;
const REPO = new URL('../../', import.meta.url);

/**
 * What each file holds, as the build of the 2025 Census files gave it: lines and points of
 * each class, and the box of the state's main roads as south, north, west, east. A new year's
 * files will change the counts a little; a large change needs a look before these are updated.
 */
const EXPECTED = {
  AR: { counts: [[78, 2_803], [692, 10_659], [2_535, 44_872], [197, 2_403]], box: [32.95, 36.55, -94.7, -89.6] },
  LA: { counts: [[131, 2_786], [658, 7_044], [5_053, 45_824], [256, 2_847]], box: [28.9, 33.1, -94.1, -88.8] },
  MS: { counts: [[70, 2_618], [403, 6_952], [1_833, 26_171], [117, 2_029]], box: [30.1, 35.05, -91.7, -88.05] },
  MO: { counts: [[253, 4_564], [845, 12_127], [1_728, 32_585], [241, 1_476]], box: [35.95, 40.65, -95.8, -89.05] },
  OK: { counts: [[145, 3_261], [1_101, 10_375], [1_166, 12_556], [172, 1_654]], box: [33.6, 37.05, -103.05, -94.4] },
  TN: { counts: [[220, 5_690], [1_451, 17_226], [2_259, 41_859], [140, 1_351]], box: [34.95, 36.7, -90.35, -81.6] },
  TX: { counts: [[545, 10_701], [2_896, 27_917], [4_640, 38_536], [570, 3_809]], box: [25.8, 36.55, -106.7, -93.45] },
};

/** City centres that an interstate passes within three kilometres of. */
const ON_AN_INTERSTATE = {
  AR: [['Little Rock', 34.7465, -92.2896], ['West Memphis', 35.1465, -90.1848], ['Fayetteville', 36.0822, -94.1719]],
  LA: [['New Orleans', 29.9511, -90.0715], ['Baton Rouge', 30.4515, -91.1871], ['Shreveport', 32.5252, -93.7502], ['Lake Charles', 30.2266, -93.2174]],
  MS: [['Jackson', 32.2988, -90.1848], ['Meridian', 32.3643, -88.7037]],
  MO: [['St. Louis', 38.627, -90.1994], ['Kansas City', 39.0997, -94.5786], ['Columbia', 38.9517, -92.3341], ['Rolla', 37.9514, -91.7713]],
  OK: [['Oklahoma City', 35.4676, -97.5164], ['Tulsa', 36.154, -95.9928], ['Moore', 35.3395, -97.4867]],
  TN: [['Nashville', 36.1627, -86.7816], ['Memphis', 35.1495, -90.049], ['Knoxville', 35.9606, -83.9207], ['Chattanooga', 35.0456, -85.3097]],
  TX: [['Dallas', 32.7767, -96.797], ['Houston', 29.7604, -95.3698], ['San Antonio', 29.4241, -98.4936], ['Austin', 30.2672, -97.7431], ['El Paso', 31.7619, -106.485]],
};

/** Towns on a U.S. highway with no interstate anywhere near: none within thirty kilometres. */
const ON_A_US_HIGHWAY_ONLY = {
  AR: [['Harrison', 36.2298, -93.1077], ['El Dorado', 33.2076, -92.6663]],
  LA: [],
  MS: [['Greenville', 33.4101, -91.0618], ['Natchez', 31.5604, -91.4032]],
  MO: [['West Plains', 36.7281, -91.8524], ['Jefferson City', 38.5767, -92.1735]],
  OK: [['Guymon', 36.6828, -101.4816], ['McAlester', 34.9334, -95.7697]],
  TN: [['Union City', 36.4242, -89.057]],
  TX: [['Lufkin', 31.3382, -94.7291]],
};

const KM_PER_DEGREE = 111.32;
/** Kilometres from a place to the nearest of the lines, measured at the place's own latitude. */
function kmToNearest([lat, lon], lines) {
  const eastScale = Math.cos((lat * Math.PI) / 180);
  const km = ([pointLat, pointLon]) => [(pointLon - lon) * KM_PER_DEGREE * eastScale, (pointLat - lat) * KM_PER_DEGREE];
  let nearest = Infinity;
  for (const line of lines) {
    for (let index = 1; index < line.length; index += 1) {
      const [[ax, ay], [bx, by]] = [km(line[index - 1]), km(line[index])];
      const [dx, dy] = [bx - ax, by - ay];
      const along = dx === 0 && dy === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy)));
      nearest = Math.min(nearest, Math.hypot(ax + along * dx, ay + along * dy));
    }
  }
  return nearest;
}

const files = new Map(STATE_CODES.map((code) => {
  const state = stateProfile(code);
  const text = readFileSync(new URL(Core.roadsPath(code), REPO), 'utf8');
  const data = deserializeRoads(text);
  return [code, { state, text, data, read: Core.readRoads(data, state) }];
}));

test('there is one roads file for each state and no other', () => {
  // Wherever the page looks for them: the folder is the page's choice, not this test's.
  const folder = Core.roadsPath('AR').replace(/[^/]+$/, '');
  const found = readdirSync(new URL(folder, REPO)).filter((name) => name.startsWith('roads'));
  assert.deepEqual(found.sort(), STATE_CODES.map((code) => Core.roadsPath(code).slice(folder.length)).sort());
  assert.deepEqual(Object.keys(EXPECTED), STATE_CODES);
});

for (const [code, { state, text, data, read }] of files) {
  const expected = EXPECTED[code];
  const linesOf = (classId) => read.byClass.get(classId);
  const allLines = () => ROAD_CLASS_IDS.flatMap(linesOf);

  test(`${state.name}: the page accepts the file for this state and for no other`, () => {
    assert.equal(read.ok, true, read.problem);
    assert.equal(data.state, code);
    for (const other of STATE_CODES.filter((entry) => entry !== code)) {
      const refused = Core.readRoads(data, stateProfile(other));
      // Only the small parts are compared. A reader that wrongly accepts the file returns every
      // road in it, and node takes minutes to print how such a result differs from a refusal.
      assert.deepEqual(
        [Object.keys(refused), refused.ok, refused.problem], [['ok', 'problem'], false, 'the file is about another state'],
        `the page must refuse the file of ${code} when it is read as that of ${other}`,
      );
    }
  });

  test(`${state.name}: the file is plain text as the build writes it, and under the size limit`, () => {
    assert.match(text, /^[\x20-\x7e\n]+$/, 'only printable ASCII and line feeds: no CR, no byte order mark');
    assert.ok(text.endsWith('};\n'));
    assert.equal(serializeRoads(data), text);
    assert.equal(text.split('\n').length, data.lines.length + 8, 'one road on each line');
    assert.ok(Buffer.byteLength(text) <= ROADS.maxFileBytes, `${Buffer.byteLength(text)} bytes`);
    assert.equal(ROADS.maxFileBytes, 1_000_000);
  });

  test(`${state.name}: the file says where its roads came from`, () => {
    const { url, name, vintage } = roadArchive(state);
    const { retrieved, ...source } = data.source;
    assert.deepEqual(source, { name, url, vintage });
    assert.equal(vintage, 'TIGER/Line 2025');
    assert.match(retrieved, /^20\d\d-\d\d-\d\d$/);
    assert.ok(url.endsWith(`_${state.fips}_prisecroads.zip`));
  });

  test(`${state.name}: every class of road is there, in order, with the expected numbers`, () => {
    const counts = ROAD_CLASS_IDS.map((id) => [linesOf(id).length, linesOf(id).reduce((sum, line) => sum + line.length, 0)]);
    assert.deepEqual(counts, expected.counts);
    assert.ok(counts.every(([lines]) => lines > 0));
    const classes = data.lines.map(([classId]) => classId);
    assert.deepEqual(classes, classes.toSorted((a, b) => a - b));
    const { lines, points } = ROADS.minimums[code];
    assert.ok(data.lines.length >= lines && counts.reduce((sum, [, count]) => sum + count, 0) >= points);
  });

  test(`${state.name}: no line is there twice, and none is a single point`, () => {
    const seen = new Set();
    for (const line of allLines()) {
      const [forward, backward] = [line.join(';'), line.toReversed().join(';')];
      assert.ok(!seen.has(forward) && !seen.has(backward), `twice: ${forward.slice(0, 60)}`);
      seen.add(forward);
      assert.ok(new Set(line.map(String)).size > 1, `one point: ${forward.slice(0, 60)}`);
    }
  });

  test(`${state.name}: the roads stay inside the state and reach across it`, () => {
    const [south, north, west, east] = expected.box;
    const points = allLines().flat();
    assert.deepEqual(points.filter(([lat, lon]) => lat < south || lat > north || lon < west || lon > east).slice(0, 3), []);
    const span = (at) => points.reduce((most, point) => Math.max(most, point[at]), -Infinity) - points.reduce((least, point) => Math.min(least, point[at]), Infinity);
    assert.ok(span(0) >= 0.85 * (north - south) && span(1) >= 0.85 * (east - west), `${span(0)} by ${span(1)} degrees`);
  });

  test(`${state.name}: interstates run where everyone knows them, and only there`, () => {
    for (const [name, lat, lon] of ON_AN_INTERSTATE[code]) {
      const km = kmToNearest([lat, lon], linesOf(1));
      assert.ok(km <= 3, `${name} is ${km.toFixed(1)} km from the nearest interstate`);
    }
    for (const [name, lat, lon] of ON_A_US_HIGHWAY_ONLY[code]) {
      const [interstate, usHighway] = [kmToNearest([lat, lon], linesOf(1)), kmToNearest([lat, lon], linesOf(2))];
      assert.ok(interstate >= 30, `${name} is ${interstate.toFixed(1)} km from an interstate`);
      assert.ok(usHighway <= 2, `${name} is ${usHighway.toFixed(1)} km from the nearest U.S. highway`);
    }
  });
}

test('Arkansas: a town on state highways alone has no U.S. highway or interstate near it', () => {
  // Mountain View, where Arkansas 5, 9 and 14 meet; U.S. 65 is forty kilometres to the west.
  const town = [35.8684, -92.1177];
  const { byClass } = files.get('AR').read;
  assert.ok(kmToNearest(town, byClass.get(3)) <= 1);
  assert.ok(kmToNearest(town, byClass.get(2)) >= 30 && kmToNearest(town, byClass.get(1)) >= 30);
});
