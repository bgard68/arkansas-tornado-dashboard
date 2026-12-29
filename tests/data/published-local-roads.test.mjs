// Checks the 75 published files in assets/local-roads/ themselves: every county has one, the
// page can read each, and well-known streets are where they should be.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import '../../assets/js/roads.js';
import '../../assets/js/local-roads.js';
import { LOCAL_ROADS } from '../../scripts/lib/config.mjs';
import { boundsOf, pointToPathMiles } from '../../scripts/lib/geometry.mjs';
import { deserializeLocalRoads, localRoadArchive, serializeLocalRoads } from '../../scripts/lib/local-roads.mjs';
import { deserialize } from '../../scripts/lib/serialize.mjs';

const Core = globalThis.TornadoCore;
const REPO = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, REPO), 'utf8');
const { counties } = deserialize(read('data/tornado-data.js'));
const files = new Map(counties.map(({ fips }) => [fips, read(Core.localRoadsPath(fips))]));
const roadsOf = new Map([...files].map(([fips, text]) => [fips, Core.readLocalRoads(deserializeLocalRoads(text), fips)]));

test('there is one file for each of the 75 counties and nothing else in the folder', () => {
  assert.equal(counties.length, 75);
  assert.deepEqual(readdirSync(new URL('assets/local-roads/', REPO)).sort(), counties.map(({ fips }) => `${fips}.js`).sort());
});

test('the page can read every file, and each is written as the build writes it', () => {
  for (const [fips, text] of files) {
    assert.equal(roadsOf.get(fips).ok, true, `${fips}: ${roadsOf.get(fips).problem}`);
    const { county, source, names, lines } = deserializeLocalRoads(text);
    assert.ok(serializeLocalRoads({ county, source, names, lines }) === text, `${fips} differs from what the build writes`);
    assert.ok(Buffer.byteLength(text) <= LOCAL_ROADS.maxFileBytes, fips);
    assert.deepEqual([source.url, source.vintage], [localRoadArchive(fips).url, LOCAL_ROADS.vintage]);
    assert.ok(lines.length >= LOCAL_ROADS.fewestInCounty, fips);
  }
});

test('every road starts within its county or at its border', () => {
  for (const { fips, polygons } of counties) {
    const { south, west, north, east } = boundsOf(polygons.flat(2));
    const astray = [...roadsOf.get(fips).byClass.values()].flat().filter(({ points: [[lat, lon]] }) => (
      lat < south - 0.01 || lat > north + 0.01 || lon < west - 0.01 || lon > east + 0.01));
    assert.equal(astray.length, 0, fips);
  }
});

test('the counts are those of the 2025 Census files', () => {
  const total = (id) => [...roadsOf.values()].reduce((sum, { byClass }) => sum + byClass.get(id).length, 0);
  // Lines of each kind, as the build of December 29, 2026 gave them. A new year changes them a little.
  assert.deepEqual([1, 2, 3, 4, 5].map(total), [80, 707, 1_829, 3_379, 248_246]);
});

test('well-known streets are where they are', () => {
  // Near the Benton County courthouse, the Capitol in Little Rock, and Dickson Street in Fayetteville.
  for (const [fips, name, point] of [['05007', 'S Main St', [36.3710, -94.2085]], ['05119', 'W Capitol Ave', [34.7455, -92.2800]], ['05143', 'W Dickson St', [36.0665, -94.1660]]]) {
    const lines = [...roadsOf.get(fips).byClass.values()].flat().filter((road) => road.name === name);
    assert.ok(lines.length > 0, name);
    const miles = Math.min(...lines.map(({ points }) => pointToPathMiles(point, points)));
    assert.ok(miles < 0.25, `${name} is ${miles.toFixed(2)} miles from where it should be`);
  }
});
