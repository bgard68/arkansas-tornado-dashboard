// Builds data/tornado-data.js from the public sources listed in docs/DATA.md.
//
//   node scripts/build-data.mjs [--night YYYY-MM-DD] [--refresh]
//
// --night    evening shown as "last night" (default in scripts/lib/config.mjs)
// --refresh  download again instead of using .cache/, except files that never change
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { ALLOWED_HOSTS, DEFAULT_NIGHT, DOWNLOAD_LIMITS } from './lib/config.mjs';
import { buildDataset } from './lib/dataset.mjs';
import { createDownloader } from './lib/download.mjs';
import { openCache, readIfExists, writeAtomically } from './lib/files.mjs';
import { gatherInputs } from './lib/inputs.mjs';
import { createReport, formatProblems, formatReport, printable } from './lib/report.mjs';
import { deserialize, serialize, toPublic } from './lib/serialize.mjs';
import { windowForNight } from './lib/time.mjs';
import { findRecordProblems, findSanityProblems } from './lib/validate.mjs';
// The page's own validator, so the build never publishes a file the page would refuse.
import '../assets/js/core.js';
import '../assets/js/validate.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const CACHE = path.join(ROOT, '.cache');
const OUTPUT = path.join(ROOT, 'data', 'tornado-data.js');

async function main() {
  const { values: options } = parseArgs({
    options: { night: { type: 'string', default: DEFAULT_NIGHT }, refresh: { type: 'boolean', default: false } },
  });
  const window = windowForNight(options.night);
  const download = createDownloader({
    fetch, sleep, allowedHosts: ALLOWED_HOSTS, limits: DOWNLOAD_LIMITS,
    onRetry: (message) => console.warn(printable(message)),
  });
  const get = await openCache({
    directory: CACHE, download, now: () => new Date().toISOString(), refresh: options.refresh,
  });

  const report = createReport();
  const { dataset, sourceRows } = buildDataset(await gatherInputs(get, window), window, report);
  const published = toPublic(dataset);
  console.log(formatReport(report.entries));
  await writeAtomically(path.join(CACHE, 'build-report.json'), `${JSON.stringify(report.entries, null, 2)}\n`);

  const previousText = await readIfExists(OUTPUT);
  const problems = [
    ...globalThis.TornadoCore.validateData(published).problems,
    ...findRecordProblems(published),
    ...findSanityProblems({
      dataset: published, sourceRows, reportEntries: report.entries, previous: previousText && deserialize(previousText),
    }),
  ];
  if (problems.length > 0) {
    console.error(`\nNot published, the existing file is unchanged:\n${formatProblems(problems)}`);
    process.exitCode = 1;
    return;
  }
  const text = serialize(published);
  await writeAtomically(OUTPUT, text);
  const { confirmedTornadoes, warnings, reports } = published.lastNight;
  console.log(`\nWrote ${published.tornadoes.length} tornadoes, ${Buffer.byteLength(text)} bytes`);
  console.log(`Night of ${options.night}: ${confirmedTornadoes} confirmed tornadoes, `
    + `${warnings.length} tornado warnings and ${reports.length} storm reports in Arkansas`);
}

try {
  await main();
} catch (error) {
  // An error message can quote a source value, so it is printed like one. The frames show where.
  const frames = String(error.stack).split('\n').filter((line) => /^\s+at /.test(line)).map(printable);
  console.error([`Build stopped, the existing file is unchanged: ${printable(error.message)}`, ...frames].join('\n'));
  process.exitCode = 1;
}
