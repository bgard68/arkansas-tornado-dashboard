// Files on disk: the download cache, and replacing a file only once its new content is complete.
import { createHash } from 'node:crypto';
import { mkdir, open, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

/** Text of a file, or null when it does not exist yet. */
export async function readIfExists(file) {
  try {
    return await readFile(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

/** Writes beside the target, then renames, so a crash never leaves a half-written file. */
export async function writeAtomically(file, content) {
  await mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.tmp`;
  await writeFile(temporary, content);
  await rename(temporary, file);
}

const sha256 = (buffer) => createHash('sha256').update(buffer).digest('hex');

/**
 * Keeps each download with its URL, time and SHA-256. A cached copy is used only when the URL
 * and hash still match, so the same cache always gives the same build.
 */
export async function openCache({ directory, download, now, refresh }) {
  const manifestFile = path.join(directory, 'manifest.json');
  const manifest = JSON.parse((await readIfExists(manifestFile)) ?? '{}');

  async function readCached(name, url) {
    const entry = manifest[name];
    if (entry?.url !== url) return null;
    const content = await readFile(path.join(directory, name));
    if (sha256(content) !== entry.sha256) {
      throw new Error(`Cached ${name} does not match its recorded hash; run again with --refresh`);
    }
    return { content, retrieved: entry.retrieved };
  }

  /**
   * `parse` turns the bytes into a value and throws on a bad answer, which is then not cached.
   * `immutable` marks a file whose content never changes under its name: a refresh keeps it.
   */
  return async function get(name, url, { parse, immutable = false }) {
    const cached = refresh && !immutable ? null : await readCached(name, url);
    if (cached) return { value: parse(cached.content), retrieved: cached.retrieved };
    const content = await download(url);
    const value = parse(content);
    const retrieved = now();
    await writeAtomically(path.join(directory, name), content);
    manifest[name] = { url, retrieved, bytes: content.length, sha256: sha256(content) };
    await writeAtomically(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
    return { value, retrieved };
  };
}

/**
 * Stands in for the download: the file of the same name in `folder`, and when it was put there.
 * A file that is empty or larger than `maxBytes` is refused.
 */
export function fromFolder(folder, maxBytes) {
  let modified = null;
  return {
    async download(url) {
      const file = path.join(folder, path.basename(new URL(url).pathname));
      // Opened once, so the file that is measured is the file that is read, whatever is done
      // to the name in between.
      const handle = await open(file);
      try {
        const { size, mtime } = await handle.stat();
        if (size === 0 || size > maxBytes) throw new Error(`${path.basename(file)} is empty or larger than ${maxBytes} bytes`);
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
