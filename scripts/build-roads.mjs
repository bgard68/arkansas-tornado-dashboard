// Builds the roads files, assets/data/roads-xx.js, from the Census road archives listed in
// scripts/lib/config.mjs. Nothing is written unless every file asked for passes its checks.
//
//   node scripts/build-roads.mjs [--state XX] [--from <folder>]
//
// --state  two-letter code; all seven states unless given
// --from   take an archive that is not in .cache/ yet from this folder instead of downloading
//          it; it is then dated by the file's own time
//
// An archive never changes under its name, so a copy in .cache/ is always used again.
import { open } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { ALLOWED_HOSTS, DOWNLOAD_LIMITS, ROADS } from './lib/config.mjs';
import { createDownloader } from './lib/download.mjs';
import { openCache, writeAtomically } from './lib/files.mjs';
import { errorMessages, formatProblems, printable } from './lib/report.mjs';
import { readRoadSource, roadArchive } from './lib/road-source.mjs';
import { buildRoadLines, findRoadsProblems, roadsFile, serializeRoads } from './lib/roads.mjs';
import { STATE_CODES, stateProfile } from './lib/states.mjs';
import { workLimit } from './lib/work-limit.mjs';
// The page's own reader, so the build never publishes a file the page would refuse.
import '../assets/js/roads.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const CACHE = path.join(ROOT, '.cache');
const { readRoads, roadsPath } = globalThis.TornadoCore;

/** Stands in for the download: the file of the same name in `folder`, and when it was put there. */
function fromFolder(folder) {
  let modified = null;
  return {
    async download(url) {
      const file = path.join(folder, path.basename(new URL(url).pathname));
      // Opened once, so the file that is measured is the file that is read, whatever is done
      // to the name in between.
      const handle = await open(file);
      try {
        const { size, mtime } = await handle.stat();
        if (size === 0 || size > DOWNLOAD_LIMITS.maxBytes) throw new Error(`${path.basename(file)} is empty or larger than ${DOWNLOAD_LIMITS.maxBytes} bytes`);
        const content = await handle.readFile();
        if (content.length !== size) throw new Error(`${path.basename(file)} changed while it was read`);
        modified = mtime.toISOString();
        return content;
      } finally {
        await handle.close();
      }
    },
    now: () => modified,
  };
}

function fromNetwork() {
  return {
    download: createDownloader({
      fetch, sleep, allowedHosts: ALLOWED_HOSTS, limits: DOWNLOAD_LIMITS,
      onRetry: (message) => console.warn(printable(message)),
    }),
    now: () => new Date().toISOString(),
  };
}

/** One state's file as text, with what went into it and anything that stops it being written. */
async function buildState(state, get) {
  const { baseName, url, name, vintage } = roadArchive(state);
  // The roads are joined and thinned as part of reading the archive, so that one whose roads
  // take too much work is refused like a damaged one, and no copy of it is kept.
  const parse = (content) => {
    const { roads, kinds } = readRoadSource(content, baseName);
    const work = workLimit(ROADS.maxWorkSteps, `The roads of ${baseName}.zip`);
    const { lines, counts } = buildRoadLines(roads, ROADS.toleranceMetres, work);
    return { lines, counts, kinds, steps: work.steps() };
  };
  const { value: { lines, counts, kinds, steps }, retrieved } = await get(`${baseName}.zip`, url, { parse, immutable: true });
  const text = serializeRoads(roadsFile({ state, source: { name, url, vintage, retrieved: retrieved.slice(0, 10) }, lines }));
  return { state, text, counts, kinds, steps, problems: findRoadsProblems({ text, counts, state, readRoads }) };
}

function describe({ state, text, counts, kinds, steps }) {
  const perClass = [...counts.byClass].map(([id, { lines, points }]) => `class ${id}: ${lines} lines, ${points} points`);
  return [
    `${state.name}: ${Buffer.byteLength(text)} bytes; ${perClass.join('; ')}`,
    `  source records by route type and feature class: ${[...kinds].map(([kind, count]) => `${kind} ${count}`).join(', ')}`,
    `  farthest a left-out point lies from its line: ${counts.movedMetres.toFixed(1)} m`,
    `  left out: ${counts.tooShort} source roads shorter than the rounding, ${counts.tooSmall} loops smaller than the tolerance, `
      + `${counts.same} lines that thinning made the same as another`,
    `  work to join and thin: ${steps} steps; the limit is ${ROADS.maxWorkSteps}`,
  ].map(printable).join('\n');
}

async function main() {
  const { values: options } = parseArgs({ options: { state: { type: 'string' }, from: { type: 'string' } } });
  const states = (options.state ? [options.state] : STATE_CODES).map(stateProfile);
  const { download, now } = options.from ? fromFolder(options.from) : fromNetwork();
  const get = await openCache({ directory: CACHE, download, now, refresh: false });

  const built = [];
  // One after the other: each archive unpacks to tens of megabytes.
  for (const state of states) built.push(await buildState(state, get));
  console.log(built.map(describe).join('\n'));

  const failed = built.filter(({ problems }) => problems.length > 0);
  if (failed.length > 0) {
    const reasons = failed.map(({ state, problems }) => `${state.name}:\n${formatProblems(problems)}`).join('\n');
    console.error(`\nNot published, the existing files are unchanged:\n${reasons}`);
    process.exitCode = 1;
    return;
  }
  for (const { state, text } of built) await writeAtomically(path.join(ROOT, roadsPath(state.code)), text);
  console.log(`\nWrote ${built.map(({ state }) => roadsPath(state.code)).join(', ')}`);
}

try {
  await main();
} catch (error) {
  // An error message can quote a source value, so it is printed like one, and so is that of
  // each error behind it: "HTTP 404" is the cause of a failed download. The frames show where.
  const frames = String(error.stack).split('\n').filter((line) => /^\s+at /.test(line)).map(printable);
  console.error([`Build stopped, the existing files are unchanged: ${errorMessages(error)}`, ...frames].join('\n'));
  process.exitCode = 1;
}
