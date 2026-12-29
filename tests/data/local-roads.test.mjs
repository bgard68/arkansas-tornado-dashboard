// Every road of a county: which records of the Census archive are drawn, how they are thinned
// and packed, and what keeps a file from being written. The archives here are made up.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import '../../assets/js/roads.js';
import '../../assets/js/local-roads.js';
import { LOCAL_ROADS } from '../../scripts/lib/config.mjs';
import { deserializeLocalRoads, findLocalProblems, localRoadArchive, packLocalRoads, readLocalSource, serializeLocalRoads } from '../../scripts/lib/local-roads.mjs';
import { workLimit } from '../../scripts/lib/work-limit.mjs';
import { NAD83, roadsZip } from './helpers/road-archive.mjs';

const Core = globalThis.TornadoCore;
const REPO = fileURLToPath(new URL('../../', import.meta.url));
const { baseName: BASE } = localRoadArchive('05143');
const LINE = [[[-94.1, 36.1], [-94.2, 36.2]]];
const zip = (roads, options) => roadsZip(roads, { base: BASE, ...options });
const read = (roads, options) => readLocalSource(zip(roads, options), BASE);

test('local roads, ramps and service roads are drawn with the main roads; paths, alleys, private roads and parking lots are counted and left out', () => {
  const kinds = ['S1400', 'S1630', 'S1640', 'S1500', 'S1710', 'S1720', 'S1730', 'S1740', 'S1750', 'S1780', 'S1810', 'S1820', 'S1830'];
  const { roads, leftOut } = read([
    { type: 'I', kind: 'S1100', parts: LINE }, { type: 'U', kind: 'S1200', parts: LINE }, { type: 'S', kind: 'S1200', parts: LINE }, { type: 'C', kind: 'S1200', parts: LINE },
    // What the kind says counts, not the route type: a street that carries a state route stays a street.
    ...kinds.map((kind) => ({ type: 'S', kind, parts: LINE, name: `Name ${kind}` })),
  ]);
  assert.deepEqual(roads.map(({ classId }) => classId), [1, 2, 3, 4, Core.LOCAL_ROAD.id, Core.LOCAL_ROAD.id, Core.LOCAL_ROAD.id]);
  assert.deepEqual([...leftOut.keys()], kinds.slice(3));
  assert.deepEqual(roads[4], { classId: 5, name: 'Name S1400', points: [[3_610_000, -9_410_000], [3_620_000, -9_420_000]] });
});

test('every part of a record is a road, and positions are rounded to the nearest hundred-thousandth, not cut off', () => {
  const { roads } = read([{ type: 'M', kind: 'S1400', name: 'Two Parts', parts: [[[-94.123456, 36.123456], [-94.123454, 36.123454]], [[-94.2, 36.2], [-94.3, 36.3]]] }]);
  assert.deepEqual(roads.map(({ name, points }) => [name, points]), [
    ['Two Parts', [[3_612_346, -9_412_346], [3_612_345, -9_412_345]]], ['Two Parts', [[3_620_000, -9_420_000], [3_630_000, -9_430_000]]]]);
});

test('only a county of Arkansas has an archive, whatever is asked for', () => {
  for (const fips of ['../../../evil?x=', '48001', '5143', '051433', '', undefined]) assert.throws(() => localRoadArchive(fips), /Not a county of Arkansas/);
});

test('an unknown kind of road, another set of files or another datum stops the build', () => {
  assert.throws(() => read([{ type: 'M', kind: 'S9999', parts: LINE }]), /row 1 has an unknown kind of road: "S9999"/);
  assert.throws(() => readLocalSource(roadsZip([{ type: 'M', kind: 'S1400', parts: LINE }]), BASE), Error);
  assert.throws(() => read([{ type: 'M', kind: 'S1400', parts: LINE }], { files: { '.prj': Buffer.from(NAD83.replaceAll('1983', '1927')) } }), /not in degrees/);
  assert.throws(() => readLocalSource(Buffer.from('not an archive'), BASE), Error);
});

test('a line keeps every bend of more than four metres, and the same road is written once', () => {
  assert.equal(LOCAL_ROADS.toleranceMetres, 4);
  // One hundred-thousandth of a degree north is 1.1 metres.
  const bent = (off) => ({ classId: 5, name: 'Oak Dr', points: [[3_600_000, -9_400_000], [3_600_000 + off, -9_399_500], [3_600_000, -9_399_000]] });
  const pointsOf = (roads) => packLocalRoads(roads).counts.points;
  assert.deepEqual([pointsOf([bent(3)]), pointsOf([bent(4)])], [2, 3]);
  const spot = { classId: 5, name: 'Dot', points: [[3_600_000, -9_400_000], [3_600_000, -9_400_000]] };
  const { names, lines } = packLocalRoads([bent(9), bent(9), spot, { ...bent(9), name: '' }, { ...bent(9), name: 'Ash St', classId: 4 }]);
  assert.deepEqual(names, ['Ash St', 'Oak Dr']);
  assert.deepEqual(lines.map(([classId, name]) => [classId, name]), [[4, 1], [5, 0], [5, 2]], 'main roads first, 0 is no name');
  const points = Core.decodeRoadLine(lines[0][2], 1e5);
  assert.deepEqual(points, [[36, -94], [36.00009, -93.995], [36, -93.99]]);
  assert.deepEqual(packLocalRoads([{ ...bent(9), name: '' }, bent(9)]), packLocalRoads([bent(9), { ...bent(9), name: '' }]), 'whatever the order of the source');
  assert.throws(() => packLocalRoads([bent(9)], workLimit(0, 'These roads')), /These roads would take more than 0 steps/);
});

test('a file is held back when it is too small, too large, off its county or not what the page can read', () => {
  const roads = Array.from({ length: LOCAL_ROADS.fewestInCounty }, (_, i) => (
    { classId: 5, name: `Road ${i}`, points: [[3_600_000 + i, -9_400_000], [3_600_000 + i, -9_399_000]] }));
  const problemsOf = (list, { box = [35.9, -94.1, 36.1, -93.9], county = '05143', change = (text) => text, counts = {} } = {}) => {
    const packed = packLocalRoads(list);
    const text = change(serializeLocalRoads({ county: '05143', source: { name: 'made up' }, ...packed }));
    return findLocalProblems({ text, county, box, counts: { ...packed.counts, ...counts }, lineCount: packed.lines.length, readLocalRoads: Core.readLocalRoads });
  };
  assert.deepEqual(problemsOf(roads), []);
  assert.match(problemsOf(roads.slice(1)).join(), /Only 499 lines; at least 500/);
  assert.match(problemsOf(roads, { box: [35, -93.9, 35.5, -93.5] }).join(), /1000 points lie outside the county, the first at 36, -94/);
  assert.deepEqual(problemsOf(roads, { box: [36.015, -94.1, 36.1, -93.9] }), [], 'a road along the border may lie a little outside');
  assert.match(problemsOf(roads, { box: [36.03, -94.1, 36.1, -93.9] }).join(), /points lie outside the county/);
  assert.match(problemsOf(roads, { county: '05007' }).join(), /page would refuse the file: the file is about another county/);
  assert.match(problemsOf(roads, { counts: { points: 7 } }).join(), /reads back as 500 lines and 1000 points, not 500 and 7/);
  assert.match(problemsOf([...roads, { ...roads[0], name: 'Caf\u00e9 St' }]).join(), /name 1 is damaged/);
  assert.match(problemsOf(roads, { change: (text) => text.replace('made up', 'x'.repeat(LOCAL_ROADS.maxFileBytes)) }).join(), /bytes; the limit is 1000000/);
});

test('the text of a name cannot leave the file', () => {
  const name = '</script><!-- \u2028';
  const text = serializeLocalRoads({ county: '05143', source: { name }, names: [name], lines: [[5, 1, 'x']] });
  assert.doesNotMatch(text, /<|\u2028/);
  assert.equal(deserializeLocalRoads(text).names[0], name);
});

describe('the build script', { concurrency: 3 }, () => {
  const square = (south, west) => [[[[south, west], [south, west + 0.4], [south + 0.4, west + 0.4], [south + 0.4, west], [south, west]]]];
  const COUNTIES = [{ fips: '05001', name: 'First', polygons: square(35, -93) }, { fips: '05003', name: 'Second', polygons: square(34, -93) }];
  const roadsOf = (south, count) => Array.from({ length: count }, (_, i) => (
    { type: 'M', kind: 'S1400', name: `Road ${i % 50}`, parts: [[[-92.9, south + 0.1 + i / 1e5], [-92.8, south + 0.1 + i / 1e5]]] }));

  /** Runs the real script in a copy of the project whose limits fit two small counties. */
  async function build(archives) {
    const root = mkdtempSync(path.join(os.tmpdir(), 'local-roads-'));
    try {
      for (const entry of ['scripts/build-local-roads.mjs', 'scripts/lib', 'assets/js/roads.js', 'assets/js/local-roads.js']) cpSync(path.join(REPO, entry), path.join(root, entry), { recursive: true });
      const config = path.join(root, 'scripts/lib/config.mjs');
      const limits = readFileSync(config, 'utf8');
      const smaller = limits.replace('fewestLines: 225_000', 'fewestLines: 1_100');
      assert.notEqual(smaller, limits);
      writeFileSync(config, smaller);
      writeFileSync(path.join(root, 'package.json'), '{"type":"module"}\n');
      for (const folder of ['incoming', 'data']) mkdirSync(path.join(root, folder));
      const data = { schemaVersion: 1, counties: COUNTIES };
      writeFileSync(path.join(root, 'data/tornado-data.js'), `globalThis.TORNADO_DATA = ${JSON.stringify(data)};\n`);
      for (const [fips, roads] of Object.entries(archives)) {
        const { baseName } = localRoadArchive(fips);
        writeFileSync(path.join(root, 'incoming', `${baseName}.zip`), roadsZip(roads, { base: baseName }));
      }
      const { status, stderr } = await new Promise((resolve) => {
        execFile(process.execPath, [path.join(root, 'scripts/build-local-roads.mjs'), '--from', path.join(root, 'incoming')], { timeout: 60_000 },
          // A failed build is a result to check, so its exit code is returned and not thrown.
          (error, stdout, text) => resolve({ status: error ? error.code : 0, stderr: text }));
      });
      const output = path.join(root, 'assets/local-roads');
      const files = existsSync(output) ? readdirSync(output) : [];
      return { status, stderr, files, text: files.length > 0 ? readFileSync(path.join(output, files[0]), 'utf8') : '' };
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }

  test('writes one file for each county, which the page accepts', async () => {
    const { status, stderr, files, text } = await build({ '05001': roadsOf(35, 600), '05003': roadsOf(34, 600) });
    assert.equal(status, 0, stderr);
    assert.deepEqual(files, ['05001.js', '05003.js']);
    const { ok, byClass } = Core.readLocalRoads(deserializeLocalRoads(text), '05001');
    assert.deepEqual([ok, byClass?.get(5).length], [true, 600]);
    assert.ok(text.endsWith('\n') && !text.includes('\r'));
  });

  test('writes nothing at all when one county fails or the whole is too small', async () => {
    const small = await build({ '05001': roadsOf(35, 600), '05003': roadsOf(34, 499) });
    assert.deepEqual([small.status, small.files], [1, []]);
    assert.match(small.stderr, /Second:\n- Only 499 lines/);
    const swapped = await build({ '05001': roadsOf(34, 600), '05003': roadsOf(34, 600) });
    assert.deepEqual([swapped.status, swapped.files], [1, []]);
    assert.match(swapped.stderr, /First:\n- 1200 points lie outside the county/);
    const few = await build({ '05001': roadsOf(35, 500), '05003': roadsOf(34, 500) });
    assert.deepEqual([few.status, few.files], [1, []]);
    assert.match(few.stderr, /Only 1000 lines in all; at least 1100/);
  });

  test('stops when an archive is missing', async () => {
    const { status, stderr, files } = await build({ '05001': roadsOf(35, 600) });
    assert.deepEqual([status, files], [1, []]);
    assert.match(stderr, /Build stopped, the existing files are unchanged/);
  });
});
