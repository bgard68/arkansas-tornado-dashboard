import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { openCache, readIfExists, writeAtomically } from '../../scripts/lib/files.mjs';

const URL_A = 'https://data.example/a';
let base;
let directory;
before(async () => { base = await mkdtemp(path.join(os.tmpdir(), 'tornado-files-')); });
beforeEach(async () => { directory = await mkdtemp(path.join(base, 'case-')); });
after(() => rm(base, { recursive: true, force: true }));

const parse = (content) => content.toString();

/** A cache over a fake server; `served` counts what was really downloaded. */
async function open({ answers = {}, refresh = false, now = () => '2026-12-23T12:00:00Z' } = {}) {
  const served = [];
  const get = await openCache({
    directory, refresh, now,
    download: async (url) => {
      served.push(url);
      return Buffer.from(answers[url] ?? 'content');
    },
  });
  return { get, served };
}

test('a write that breaks off half way leaves the old file as it was', async () => {
  const file = path.join(directory, 'data.js');
  await writeAtomically(file, 'good');
  async function* breaksOff() {
    yield 'half';
    throw new Error('disk full');
  }
  await assert.rejects(writeAtomically(file, breaksOff()), /disk full/);
  assert.equal(await readFile(file, 'utf8'), 'good');
});

test('a finished write replaces the file, creates its folder and leaves nothing beside it', async () => {
  const file = path.join(directory, 'new', 'data.js');
  await writeAtomically(file, 'one');
  await writeAtomically(file, 'two');
  assert.equal(await readFile(file, 'utf8'), 'two');
  assert.deepEqual(await readdir(path.dirname(file)), ['data.js']);
});

test('a missing file reads as null; any other failure is an error', async () => {
  assert.equal(await readIfExists(path.join(directory, 'none')), null);
  await assert.rejects(readIfExists(directory));
});

test('a cached download is used again with the time it was fetched', async () => {
  await (await open()).get('a.txt', URL_A, { parse });
  const { get, served } = await open({ now: () => '2027-01-01T00:00:00Z' });
  assert.deepEqual(await get('a.txt', URL_A, { parse }), { value: 'content', retrieved: '2026-12-23T12:00:00Z' });
  assert.deepEqual(served, []);
});

test('a cached file is not used for another address', async () => {
  await (await open()).get('a.txt', URL_A, { parse });
  const { get, served } = await open({ answers: { [`${URL_A}2`]: 'other' } });
  assert.equal((await get('a.txt', `${URL_A}2`, { parse })).value, 'other');
  assert.equal(served.length, 1);
});

test('a cached file that was changed on disk stops the build', async () => {
  await (await open()).get('a.txt', URL_A, { parse });
  await writeFile(path.join(directory, 'a.txt'), 'tampered');
  await assert.rejects((await open()).get('a.txt', URL_A, { parse }), /does not match its recorded hash/);
});

test('a refresh downloads again, except files that never change', async () => {
  const first = await open();
  await first.get('a.txt', URL_A, { parse });
  await first.get('fixed.txt', `${URL_A}/fixed`, { parse, immutable: true });
  const { get, served } = await open({ refresh: true, answers: { [URL_A]: 'newer' } });
  assert.equal((await get('a.txt', URL_A, { parse })).value, 'newer');
  assert.equal((await get('fixed.txt', `${URL_A}/fixed`, { parse, immutable: true })).value, 'content');
  assert.deepEqual(served, [URL_A]);
});

test('an answer that cannot be read is not kept, and the good copy survives it', async () => {
  await (await open()).get('a.txt', URL_A, { parse });
  const strict = (content) => {
    if (content.toString() !== 'content') throw new Error('not the expected data');
    return content.toString();
  };
  const refreshing = await open({ refresh: true, answers: { [URL_A]: '<html>sorry</html>' } });
  await assert.rejects(refreshing.get('a.txt', URL_A, { parse: strict }), /not the expected data/);
  assert.equal((await (await open()).get('a.txt', URL_A, { parse: strict })).value, 'content');
});
