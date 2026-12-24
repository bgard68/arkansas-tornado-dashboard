import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDownloader } from '../../scripts/lib/download.mjs';

const URL_OK = 'https://data.example/file.csv';
const LIMITS = { timeoutMs: 1_000, attempts: 4, backoffMs: 100, maxBackoffMs: 250, maxBytes: 10 };

/** Answers each request with the next of the given steps: a Response, or an Error to throw. */
function setUp(...steps) {
  const requests = [];
  const waits = [];
  const retries = [];
  const download = createDownloader({
    fetch: async (url, options) => {
      requests.push({ url, options });
      const step = steps[Math.min(requests.length, steps.length) - 1]();
      if (step instanceof Error) throw step;
      return step;
    },
    sleep: async (ms) => waits.push(ms),
    allowedHosts: new Set(['data.example']),
    limits: LIMITS,
    onRetry: (message) => retries.push(message),
  });
  return { download, requests, waits, retries };
}

const ok = (body = 'content') => () => new Response(body);
const status = (code) => () => new Response('x', { status: code });

test('a download returns the bytes and never follows a redirect', async () => {
  const { download, requests } = setUp(ok());
  assert.equal((await download(URL_OK)).toString(), 'content');
  assert.equal(requests[0].options.redirect, 'error');
  assert.ok(requests[0].options.signal instanceof AbortSignal);
});

test('a brief failure is tried again after a growing, capped wait', async () => {
  const { download, waits, retries } = setUp(() => new Error('reset'), status(503), status(429), ok());
  assert.equal((await download(URL_OK)).toString(), 'content');
  assert.deepEqual(waits, [100, 200, 250]);
  assert.equal(retries.length, 3);
});

test('a lasting failure stops after the allowed number of tries', async () => {
  const { download, requests } = setUp(status(503));
  await assert.rejects(download(URL_OK), /failed after 4 attempt/);
  assert.equal(requests.length, 4);
});

test('a missing file is not asked for again', async () => {
  const { download, requests } = setUp(status(404));
  await assert.rejects(download(URL_OK), (error) => error.cause.message === 'HTTP 404');
  assert.equal(requests.length, 1);
});

test('an empty answer is a failure, not an empty source', async () => {
  const { download, requests } = setUp(ok(''));
  await assert.rejects(download(URL_OK), (error) => error.cause.message === 'Response is empty');
  assert.equal(requests.length, 4);
});

test('an answer that is too large is refused at once', async () => {
  const { download, requests } = setUp(ok('12345678901'));
  await assert.rejects(download(URL_OK), (error) => /larger than 10 bytes/.test(error.cause.message));
  assert.equal(requests.length, 1);
  assert.equal((await setUp(ok('1234567890')).download(URL_OK)).length, 10);
});

test('only https addresses on the allowlist are ever contacted', async () => {
  for (const url of ['http://data.example/x', 'https://other.example/x', 'https://data.example.evil.example/x', 'file:///x']) {
    const { download, requests } = setUp(ok());
    await assert.rejects(download(url), /Refusing to download/, url);
    assert.equal(requests.length, 0, url);
  }
});
