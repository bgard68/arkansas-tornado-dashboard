// HTTPS download with a host allowlist, timeout, size cap and bounded retries with backoff.

/** A failure that trying again cannot fix. */
class PermanentError extends Error {}

const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504]);

function checkUrl(url, allowedHosts) {
  const { protocol, host } = new URL(url);
  if (protocol !== 'https:' || !allowedHosts.has(host)) {
    throw new PermanentError(`Refusing to download from ${protocol}//${host}`);
  }
}

async function readCapped(response, maxBytes) {
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > maxBytes) throw new PermanentError(`Response is larger than ${maxBytes} bytes`);
    chunks.push(chunk);
  }
  if (size === 0) throw new Error('Response is empty');
  return Buffer.concat(chunks);
}

/**
 * @param {{fetch: typeof fetch, sleep: (ms: number) => Promise<unknown>, allowedHosts: Set<string>,
 *   limits: {timeoutMs: number, attempts: number, backoffMs: number, maxBackoffMs: number, maxBytes: number},
 *   onRetry?: (message: string) => void}} options
 * @returns {(url: string) => Promise<Buffer>}
 */
export function createDownloader({ fetch, sleep, allowedHosts, limits, onRetry = () => {} }) {
  async function attempt(url) {
    // A redirect could leave the allowlist, so it is an error rather than followed.
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(limits.timeoutMs) });
    if (!response.ok) {
      const message = `HTTP ${response.status}`;
      throw RETRYABLE_STATUS.has(response.status) ? new Error(message) : new PermanentError(message);
    }
    return readCapped(response, limits.maxBytes);
  }

  return async function download(url) {
    checkUrl(url, allowedHosts);
    for (let tries = 1; ; tries += 1) {
      try {
        return await attempt(url);
      } catch (error) {
        if (error instanceof PermanentError || tries >= limits.attempts) {
          throw new Error(`Download failed after ${tries} attempt(s): ${url}`, { cause: error });
        }
        const wait = Math.min(limits.maxBackoffMs, limits.backoffMs * 2 ** (tries - 1));
        onRetry(`Retry ${tries} in ${wait} ms (${error.cause?.code ?? error.message}): ${url}`);
        await sleep(wait);
      }
    }
  };
}
