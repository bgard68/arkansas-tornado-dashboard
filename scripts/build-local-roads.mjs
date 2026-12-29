// Builds the files with every road of a county, assets/local-roads/05xxx.js, one for each of the
// 75 counties of Arkansas, from the Census archives listed in scripts/lib/config.mjs. Nothing
// is written unless every county passes its checks.
//
//   node scripts/build-local-roads.mjs [--from <folder>]
//
// --from   take an archive that is not in .cache/ yet from this folder instead of downloading
//          it; it is then dated by the file's own time
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { ALLOWED_HOSTS, DOWNLOAD_LIMITS, LOCAL_ROADS } from './lib/config.mjs';
import { createDownloader } from './lib/download.mjs';
import { fromFolder, openCache, writeAtomically } from './lib/files.mjs';
import { boundsOf } from './lib/geometry.mjs';
import { findLocalProblems, localRoadArchive, packLocalRoads, readLocalSource, serializeLocalRoads } from './lib/local-roads.mjs';
import { errorMessages, formatProblems, printable } from './lib/report.mjs';
import { deserialize } from './lib/serialize.mjs';
// The page's own reader, so the build never publishes a file the page would refuse.
import '../assets/js/roads.js';
import '../assets/js/local-roads.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const { localRoadsPath, readLocalRoads } = globalThis.TornadoCore;

const fromNetwork = () => ({
  download: createDownloader({
    fetch, sleep, allowedHosts: ALLOWED_HOSTS, limits: DOWNLOAD_LIMITS,
    onRetry: (message) => console.warn(printable(message)),
  }),
  now: () => new Date().toISOString(),
});

async function buildCounty({ fips, name: county, polygons }, get) {
  const { baseName, url, name, vintage } = localRoadArchive(fips);
  const parse = (content) => {
    const { roads, leftOut } = readLocalSource(content, baseName);
    return { ...packLocalRoads(roads), leftOut };
  };
  const { value: { names, lines, counts, leftOut }, retrieved } = await get(`${baseName}.zip`, url, { parse, immutable: true });
  const text = serializeLocalRoads({ county: fips, source: { name, url, vintage, retrieved: retrieved.slice(0, 10) }, names, lines });
  const { south, west, north, east } = boundsOf(polygons.flat(2));
  const problems = findLocalProblems({ text, county: fips, box: [south, west, north, east], counts, lineCount: lines.length, readLocalRoads });
  return { fips, county, text, lines: lines.length, counts, leftOut, problems };
}

async function main() {
  const { values: options } = parseArgs({ options: { from: { type: 'string' } } });
  const { download, now } = options.from ? fromFolder(options.from, DOWNLOAD_LIMITS.maxBytes) : fromNetwork();
  const get = await openCache({ directory: path.join(ROOT, '.cache'), download, now, refresh: false });
  const { counties } = deserialize(await readFile(path.join(ROOT, 'data/tornado-data.js'), 'utf8'));

  const built = [];
  // One after the other, to go easy on the Census server.
  for (const county of counties) built.push(await buildCounty(county, get));
  for (const { fips, county, text, lines, counts } of built) {
    console.log(printable(`${fips} ${county}: ${Buffer.byteLength(text)} bytes, ${lines} lines, ${counts.points} points; farthest left-out point ${counts.movedMetres.toFixed(1)} m`));
  }
  const total = built.reduce((sum, { lines }) => sum + lines, 0);
  const leftOut = new Map();
  for (const [kind, count] of built.flatMap((each) => [...each.leftOut])) leftOut.set(kind, (leftOut.get(kind) ?? 0) + count);
  console.log(`${built.length} counties, ${total} lines, ${built.reduce((sum, { text }) => sum + Buffer.byteLength(text), 0)} bytes`);
  console.log(`Records left out by kind: ${[...leftOut].sort().map(([kind, count]) => `${kind} ${count}`).join(', ')}`);

  const failed = built.filter(({ problems }) => problems.length > 0).map(({ county, problems }) => `${printable(county)}:\n${formatProblems(problems)}`);
  if (total < LOCAL_ROADS.fewestLines) failed.push(`Only ${total} lines in all; at least ${LOCAL_ROADS.fewestLines} are expected`);
  if (failed.length > 0) {
    console.error(`\nNot published, the existing files are unchanged:\n${failed.join('\n')}`);
    process.exitCode = 1;
    return;
  }
  for (const { fips, text } of built) await writeAtomically(path.join(ROOT, localRoadsPath(fips)), text);
  console.log(`\nWrote ${built.length} files, assets/local-roads/05xxx.js`);
}

try {
  await main();
} catch (error) {
  // An error message can quote a source value, so it is printed like one. The frames show where.
  const frames = String(error.stack).split('\n').filter((line) => /^\s+at /.test(line)).map(printable);
  console.error([`Build stopped, the existing files are unchanged: ${errorMessages(error)}`, ...frames].join('\n'));
  process.exitCode = 1;
}
