// Runs the real roads build script on a made-up archive, with no network, in a temporary copy
// of the project. Each sandbox is a copy of its own, so tests can run side by side.
import { execFile } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../../../', import.meta.url));
const FAKE_FETCH = new URL('./fake-fetch.mjs', import.meta.url).href;
const COPIED = ['scripts/build-roads.mjs', 'scripts/lib', 'assets/js/roads.js'];
const DOWNLOADED = new Date('2026-12-20T15:00:00Z');
/** The number the Census gives each state these tests build, which is in the name of its archive. */
const CENSUS_NUMBERS = { AR: '05', LA: '22' };

/** A copy of the build with `archive` where --from finds the roads of the state, Arkansas unless given. */
export function roadsSandbox(archive, code = 'AR') {
  const ARCHIVE = `tl_2025_${CENSUS_NUMBERS[code]}_prisecroads.zip`;
  const root = mkdtempSync(path.join(os.tmpdir(), 'roads-numbers-'));
  for (const entry of COPIED) cpSync(path.join(REPO, entry), path.join(root, entry), { recursive: true });
  writeFileSync(path.join(root, 'package.json'), '{"type":"module"}\n');
  for (const folder of ['incoming', 'served']) mkdirSync(path.join(root, folder));
  writeFileSync(path.join(root, 'incoming', ARCHIVE), archive);
  utimesSync(path.join(root, 'incoming', ARCHIVE), DOWNLOADED, DOWNLOADED);
  const output = path.join(root, `assets/data/roads-${code.toLowerCase()}.js`);
  return {
    /** Builds the state, from the folder unless `fromFolder` is false; gives the exit code and what was printed. */
    build: ({ fromFolder = true } = {}) => new Promise((resolve) => {
      execFile(
        process.execPath, ['--import', FAKE_FETCH, path.join(root, 'scripts/build-roads.mjs'), '--state', code, ...(fromFolder ? ['--from', path.join(root, 'incoming')] : [])],
        { env: { ...process.env, SOURCES_DIR: path.join(root, 'served') }, timeout: 120_000, maxBuffer: 16 * 1024 * 1024 },
        // A failed build is a result to check, so its exit code is returned and not thrown.
        (error, stdout, stderr) => resolve({ status: error ? error.code : 0, stdout, stderr }),
      );
    }),
    output: () => (existsSync(output) ? readFileSync(output, 'utf8') : null),
    keptArchive: () => existsSync(path.join(root, '.cache', ARCHIVE)),
    remove: () => rmSync(root, { recursive: true, force: true }),
  };
}
