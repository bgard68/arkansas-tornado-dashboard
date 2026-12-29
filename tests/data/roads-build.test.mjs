// The roads build script as a whole, on a made-up archive and with no network, in a temporary
// copy of the project. Every case works in a copy of its own, so the cases can run side by side.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, test } from 'node:test';
import '../../assets/js/roads.js';
import { ROADS } from '../../scripts/lib/config.mjs';
import { deserializeRoads } from '../../scripts/lib/roads.mjs';
import { roadsZip } from './helpers/road-archive.mjs';

const Core = globalThis.TornadoCore;
const REPO = fileURLToPath(new URL('../../', import.meta.url));
const FAKE_FETCH = new URL('./helpers/fake-fetch.mjs', import.meta.url).href;
/** The file that helpers/fake-fetch.mjs serves for an address it has no name for. */
const ANY_ADDRESS = 'unknown address';
const COPIED = ['scripts/build-roads.mjs', 'scripts/lib', 'assets/js/roads.js'];
const ARCHIVE = 'tl_2025_05_prisecroads.zip';
const OUTPUT = 'assets/data/roads-ar.js';
const DOWNLOADED = new Date('2026-12-20T15:00:00Z');

const ROAD_COUNT = ROADS.minimums.AR.lines + 100;
const POINTS_PER_ROAD = Math.ceil(ROADS.minimums.AR.points / ROADS.minimums.AR.lines) + 1;
const KINDS = [['I', 'S1100'], ['U', 'S1200'], ['S', 'S1200'], ['C', 'S1200'], ['M', 'S1200']];

/**
 * `count` short roads inside Arkansas that touch nothing, each a zigzag that swings 110 metres
 * to either side, far more than thinning may take away.
 */
function manyRoads(count = ROAD_COUNT) {
  return Array.from({ length: count }, (_, index) => {
    const [south, west] = [33.1 + (index % 60) * 0.05, -94.5 + Math.floor(index / 60) * 0.07];
    const [type, kind] = KINDS[index % KINDS.length];
    const line = Array.from({ length: POINTS_PER_ROAD }, (__, step) => [west + step * 0.002, south + (step % 2) * 0.001]);
    return { type, kind, parts: [line] };
  });
}

function createSandbox() {
  const root = mkdtempSync(path.join(os.tmpdir(), 'roads-build-'));
  for (const entry of COPIED) cpSync(path.join(REPO, entry), path.join(root, entry), { recursive: true });
  writeFileSync(path.join(root, 'package.json'), '{"type":"module"}\n');
  for (const folder of ['incoming', 'served']) mkdirSync(path.join(root, folder));
  return sandboxAt(root);
}

function sandboxAt(root) {
  const output = path.join(root, OUTPUT);
  return {
    incoming: path.join(root, 'incoming'),
    clone() {
      const copy = mkdtempSync(path.join(os.tmpdir(), 'roads-build-'));
      cpSync(root, copy, { recursive: true });
      return sandboxAt(copy);
    },
    /** Puts an archive where --from finds it, dated as if it had been fetched on that day. */
    putArchive(bytes, name = ARCHIVE) {
      writeFileSync(path.join(root, 'incoming', name), bytes);
      utimesSync(path.join(root, 'incoming', name), DOWNLOADED, DOWNLOADED);
    },
    /** Puts an archive where the stand-in for the network serves it, whatever the address. */
    serve: (bytes) => writeFileSync(path.join(root, 'served', ANY_ADDRESS), bytes),
    run: (...args) => new Promise((resolve) => {
      execFile(
        process.execPath, ['--import', FAKE_FETCH, path.join(root, 'scripts/build-roads.mjs'), ...args],
        { env: { ...process.env, SOURCES_DIR: path.join(root, 'served') }, timeout: 60_000, maxBuffer: 16 * 1024 * 1024 },
        // A failed build is a result to check, so its exit code is returned and not thrown.
        (error, stdout, stderr) => resolve({ status: error ? error.code : 0, stdout, stderr }),
      );
    }),
    readOutput: () => readFileSync(output, 'utf8'),
    removeOutput: () => rmSync(output),
    outputFiles: () => (existsSync(path.dirname(output)) ? readdirSync(path.dirname(output)) : []),
    cached: () => JSON.parse(readFileSync(path.join(root, '.cache', 'manifest.json'), 'utf8')),
    forgetDownloads: () => rmSync(path.join(root, '.cache'), { recursive: true, force: true }),
    remove: () => rmSync(root, { recursive: true, force: true }),
  };
}

let original;
let good;
before(async () => {
  original = createSandbox();
  original.putArchive(roadsZip(manyRoads()));
  const { status, stderr } = await original.run('--state', 'AR', '--from', original.incoming);
  assert.equal(status, 0, stderr);
  good = original.readOutput();
});
after(() => original.remove());

/** Runs `check` on a copy of the good build and removes the copy. */
async function inCopy(check) {
  const sandbox = original.clone();
  try {
    await check(sandbox);
  } finally {
    sandbox.remove();
  }
}

describe('the roads build', { concurrency: 6 }, () => {
  test('writes a file the page accepts, with every road and where it came from', () => {
    const data = deserializeRoads(good);
    const { ok, byClass } = Core.readRoads(data, { code: 'AR' });
    assert.equal(ok, true);
    // One road in five is an interstate, a U.S. or a state highway; two in five are other roads.
    assert.deepEqual([...byClass].map(([id, lines]) => [id, lines.length]), [[1, ROAD_COUNT / 5], [2, ROAD_COUNT / 5], [3, ROAD_COUNT / 5], [4, (ROAD_COUNT / 5) * 2]]);
    assert.ok([...byClass.values()].flat().every((line) => line.length === POINTS_PER_ROAD));
    assert.deepEqual(data.source, {
      name: 'U.S. Census Bureau TIGER/Line Shapefiles, primary and secondary roads',
      url: 'https://www2.census.gov/geo/tiger/TIGER2025/PRISECROADS/tl_2025_05_prisecroads.zip',
      vintage: 'TIGER/Line 2025', retrieved: '2026-12-20',
    });
    assert.deepEqual(original.outputFiles(), ['roads-ar.js']);
    assert.ok(good.endsWith('\n') && !good.includes('\r') && !good.startsWith('\uFEFF'));
  });

  test('gives the same bytes again from its own copy of the archive, without the folder or the network', () => inCopy(async (sandbox) => {
    sandbox.putArchive(Buffer.from('this is not the archive any more'));
    const { status, stdout, stderr } = await sandbox.run('--state', 'AR');
    assert.equal(status, 0, stderr);
    assert.equal(sandbox.readOutput(), good);
    assert.match(stdout, /Arkansas: \d+ bytes; class 1: 660 lines/);
    assert.match(stdout, /source records by route type and feature class: C S1200 660, I S1100 660, M S1200 660, S S1200 660, U S1200 660/);
    // Each road is 18 points that touch nothing and all stay: 16 steps to find that its
    // stretches are new, 33 to walk it, and 136 to thin it.
    assert.match(stdout, new RegExp(`work to join and thin: ${ROAD_COUNT * (16 + 33 + 136)} steps; the limit is ${ROADS.maxWorkSteps}\\n`));
    const again = await sandbox.run('--state', 'AR', '--from', sandbox.incoming);
    assert.equal(again.status, 0, again.stderr);
    assert.equal(sandbox.readOutput(), good);
  }));

  test('downloads an archive it does not have yet, and dates the file by that day', () => inCopy(async (sandbox) => {
    sandbox.forgetDownloads();
    sandbox.serve(roadsZip(manyRoads()));
    const { status, stderr } = await sandbox.run('--state', 'AR');
    assert.equal(status, 0, stderr);
    const { url, retrieved } = sandbox.cached()[ARCHIVE];
    assert.equal(url, 'https://www2.census.gov/geo/tiger/TIGER2025/PRISECROADS/tl_2025_05_prisecroads.zip');
    assert.notEqual(retrieved.slice(0, 10), '2026-12-20');
    assert.equal(sandbox.readOutput(), good.replace('"retrieved":"2026-12-20"', `"retrieved":"${retrieved.slice(0, 10)}"`));
  }));

  test('stops when the archive can be had neither from the folder nor from the network', () => inCopy(async (sandbox) => {
    sandbox.forgetDownloads();
    const offline = await sandbox.run('--state', 'AR');
    assert.equal(offline.status, 1);
    assert.match(offline.stderr, /Build stopped, the existing files are unchanged: Download failed after 1 attempt\(s\): https:\/\/www2\.census\.gov\//);
    // With the reason, which the downloader gives as the cause of its error.
    assert.match(offline.stderr, /^Build stopped, [^\n]*\/tl_2025_05_prisecroads\.zip; cause: HTTP 404\n/);
    const missing = await sandbox.run('--state', 'LA', '--from', sandbox.incoming);
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /Build stopped, the existing files are unchanged: ENOENT/);
    assert.equal(sandbox.readOutput(), good);
    assert.deepEqual(sandbox.outputFiles(), ['roads-ar.js']);
  }));

  test('leaves the existing file alone when the new archive has suspiciously few roads', () => inCopy(async (sandbox) => {
    sandbox.forgetDownloads();
    sandbox.putArchive(roadsZip(manyRoads(ROADS.minimums.AR.lines - 1)));
    const { status, stdout, stderr } = await sandbox.run('--state', 'AR', '--from', sandbox.incoming);
    assert.equal(status, 1);
    assert.match(stderr, /Not published, the existing files are unchanged:\nArkansas:\n- Only 3199 lines and \d+ points; at least 3200 and 54000 are expected/);
    assert.doesNotMatch(stdout, /Wrote/);
    assert.equal(sandbox.readOutput(), good);
  }));

  const wrongChecksum = (file) => (file.name.endsWith('.shp') ? { ...file, crc: 1 } : file);
  const largerThanStated = (file) => (file.name.endsWith('.dbf') ? { ...file, bytes: 100 } : file);
  // One more road, which leaves a point and comes back to it 11,000 times. Finding that it
  // has each stretch already would take 60.5 million steps, more than the limit allows.
  const crowded = [-93, 34];
  const spokes = Array.from({ length: 11_000 }, (_, index) => [[-93 + (index % 100) / 1000, 34.001 + Math.floor(index / 100) / 1000], crowded]).flat();
  const slowRoad = { type: 'S', kind: 'S1200', parts: [[crowded, ...spokes]] };
  const DAMAGED = [
    ['made to take hours to join', () => roadsZip([...manyRoads(), slowRoad]), /The roads of tl_2025_05_prisecroads\.zip would take more than 60000000 steps of work, which no real roads come near\n/],
    ['cut short', () => roadsZip(manyRoads()).subarray(0, -30), /tl_2025_05_prisecroads\.zip has no end record/],
    ['a web page', () => Buffer.from('<html>Not found</html>'), /tl_2025_05_prisecroads\.zip has no end record/],
    ['changed inside', () => roadsZip(manyRoads(), { entry: wrongChecksum }), /tl_2025_05_prisecroads\.zip holds "tl_2025_05_prisecroads\.shp" with a wrong checksum/],
    ['larger than it states', () => roadsZip(manyRoads(), { entry: largerThanStated }), /tl_2025_05_prisecroads\.zip has damaged or oversized data for "tl_2025_05_prisecroads\.dbf"/],
    ['empty', () => Buffer.alloc(0), /tl_2025_05_prisecroads\.zip is empty or larger than/],
  ];
  for (const [name, damagedArchive, message] of DAMAGED) {
    test(`stops on an archive that is ${name}, and keeps no copy of it`, () => inCopy(async (sandbox) => {
      sandbox.forgetDownloads();
      sandbox.putArchive(damagedArchive());
      const { status, stderr } = await sandbox.run('--state', 'AR', '--from', sandbox.incoming);
      assert.equal(status, 1);
      assert.match(stderr, /^Build stopped, the existing files are unchanged: /);
      assert.match(stderr, message);
      assert.equal(sandbox.readOutput(), good);
      assert.equal(existsSync(path.join(sandbox.incoming, '..', '.cache', ARCHIVE)), false);
    }));
  }

  test('writes no state at all when one of them fails', () => inCopy(async (sandbox) => {
    // All seven states are asked for, and the folder has the archive of Arkansas alone. Its
    // file is taken away first, so that writing it again would show.
    sandbox.removeOutput();
    const { status, stderr } = await sandbox.run('--from', sandbox.incoming);
    assert.equal(status, 1);
    assert.match(stderr, /Build stopped, the existing files are unchanged: ENOENT/);
    assert.deepEqual(sandbox.outputFiles(), []);
    // Arkansas alone is then written as before.
    assert.equal((await sandbox.run('--state', 'AR')).status, 0);
    assert.equal(sandbox.readOutput(), good);
  }));

  test('refuses a state it does not know', () => inCopy(async (sandbox) => {
    const { status, stderr } = await sandbox.run('--state', 'ZZ');
    assert.equal(status, 1);
    assert.match(stderr, /Unknown state "ZZ"; use one of AR, LA, MS, MO, OK, TN, TX/);
  }));
});
