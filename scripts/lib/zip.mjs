// Reads a ZIP archive held in memory. The archive comes from outside, so every length, count
// and offset is checked before it is used, and nothing is unpacked beyond what was declared.
import { crc32, inflateRawSync } from 'node:zlib';

const END_RECORD = 0x06054b50;
const END_RECORD_BYTES = 22;
const MAX_COMMENT_BYTES = 0xffff;
const DIRECTORY_ENTRY = 0x02014b50;
const DIRECTORY_ENTRY_BYTES = 46;
const LOCAL_HEADER = 0x04034b50;
const LOCAL_HEADER_BYTES = 30;
const ENCRYPTED = 1;
const STORED = 0;
const DEFLATED = 8;
/** A count or size of all ones says "look in the ZIP64 record", which is not read here. */
const ZIP64_COUNT = 0xffff;
const ZIP64_SIZE = 0xffffffff;

/** The end record is the last thing in the file, after a comment of any length up to 65,535. */
function findEndRecord(buffer, fail) {
  const lowest = Math.max(0, buffer.length - END_RECORD_BYTES - MAX_COMMENT_BYTES);
  for (let at = buffer.length - END_RECORD_BYTES; at >= lowest; at -= 1) {
    if (buffer.readUInt32LE(at) === END_RECORD && at + END_RECORD_BYTES + buffer.readUInt16LE(at + 20) === buffer.length) return at;
  }
  return fail('has no end record, so it is cut short or not a ZIP file');
}

function readDirectory(buffer, { maxEntries, maxBytes }, fail) {
  const end = findEndRecord(buffer, fail);
  const [disk, firstDisk, here, count] = [4, 6, 8, 10].map((offset) => buffer.readUInt16LE(end + offset));
  const [size, start] = [buffer.readUInt32LE(end + 12), buffer.readUInt32LE(end + 16)];
  if (disk !== 0 || firstDisk !== 0 || here !== count) fail('is one part of an archive in several files');
  if (count === ZIP64_COUNT || size === ZIP64_SIZE || start === ZIP64_SIZE) fail('is a ZIP64 archive');
  if (count === 0 || count > maxEntries) fail(`lists ${count} files; 1 to ${maxEntries} are allowed`);
  if (start + size > end) fail('has a file list that runs past its end');

  const entries = new Map();
  let [at, total] = [start, 0];
  for (let index = 0; index < count; index += 1) {
    if (at + DIRECTORY_ENTRY_BYTES > start + size || buffer.readUInt32LE(at) !== DIRECTORY_ENTRY) fail(`has a damaged file list at entry ${index + 1}`);
    const [flags, method] = [buffer.readUInt16LE(at + 8), buffer.readUInt16LE(at + 10)];
    const [checksum, packed, bytes] = [16, 20, 24].map((offset) => buffer.readUInt32LE(at + offset));
    const [nameBytes, extraBytes, commentBytes] = [28, 30, 32].map((offset) => buffer.readUInt16LE(at + offset));
    const offset = buffer.readUInt32LE(at + 42);
    const next = at + DIRECTORY_ENTRY_BYTES + nameBytes + extraBytes + commentBytes;
    if (next > start + size) fail(`has a damaged file list at entry ${index + 1}`);
    const name = buffer.toString('utf8', at + DIRECTORY_ENTRY_BYTES, at + DIRECTORY_ENTRY_BYTES + nameBytes);
    if (entries.has(name)) fail(`lists ${JSON.stringify(name)} twice`);
    if (packed === ZIP64_SIZE || bytes === ZIP64_SIZE || offset === ZIP64_SIZE) fail('is a ZIP64 archive');
    total += bytes;
    if (total > maxBytes) fail(`would unpack to more than ${maxBytes} bytes`);
    entries.set(name, { name, flags, method, checksum, packed, bytes, offset, limit: start });
    at = next;
  }
  if (at !== start + size) fail('has a file list of another length than it states');
  return entries;
}

/** The packed bytes of one file, after checking that its own header agrees with the file list. */
function packedBytes(buffer, entry, fail) {
  const { name, offset, packed, limit } = entry;
  if (offset + LOCAL_HEADER_BYTES > limit || buffer.readUInt32LE(offset) !== LOCAL_HEADER) fail(`has no header for ${JSON.stringify(name)}`);
  const [nameBytes, extraBytes] = [buffer.readUInt16LE(offset + 26), buffer.readUInt16LE(offset + 28)];
  const start = offset + LOCAL_HEADER_BYTES + nameBytes + extraBytes;
  if (start + packed > limit) fail(`has data for ${JSON.stringify(name)} that runs past its end`);
  if (buffer.toString('utf8', offset + LOCAL_HEADER_BYTES, offset + LOCAL_HEADER_BYTES + nameBytes) !== name
    || buffer.readUInt16LE(offset + 8) !== entry.method) fail(`describes ${JSON.stringify(name)} in two different ways`);
  return buffer.subarray(start, start + packed);
}

function unpack(packed, { name, method, bytes }, fail) {
  if (method === STORED) return packed;
  if (method !== DEFLATED) return fail(`packs ${JSON.stringify(name)} in a way that is not supported (method ${method})`);
  try {
    // One byte of room past the stated size, so that a file that is larger shows as larger.
    return inflateRawSync(packed, { maxOutputLength: bytes + 1 });
  } catch (error) {
    // zlib throws for damaged data (code Z_...) and for output past the limit (a RangeError).
    // Both mean the archive is not what it says; anything else is a fault and is rethrown.
    if (!(error instanceof RangeError) && !String(error.code).startsWith('Z_')) throw error;
    return fail(`has damaged or oversized data for ${JSON.stringify(name)}`, error);
  }
}

/**
 * Opens an archive. `label` names it in error messages; `maxBytes` caps what all its files
 * together may unpack to, by their stated sizes, before anything is unpacked.
 * @param {Buffer} buffer
 * @param {{label: string, maxEntries: number, maxBytes: number}} options
 * @returns {{names: string[], read: (name: string) => Buffer}}
 */
export function openZip(buffer, { label, maxEntries, maxBytes }) {
  const fail = (problem, cause) => {
    throw new Error(`${label} ${problem}`, { cause });
  };
  if (!Buffer.isBuffer(buffer) || buffer.length < END_RECORD_BYTES) fail('is too short to be a ZIP file');
  const entries = readDirectory(buffer, { maxEntries, maxBytes }, fail);
  return {
    names: [...entries.keys()],
    /** One file's content, checked against its stated size and CRC-32. */
    read(name) {
      const entry = entries.get(name);
      if (!entry) fail(`does not hold ${JSON.stringify(name)}`);
      if ((entry.flags & ENCRYPTED) !== 0) fail(`holds ${JSON.stringify(name)} encrypted`);
      const content = unpack(packedBytes(buffer, entry, fail), entry, fail);
      if (content.length !== entry.bytes) fail(`states ${entry.bytes} bytes for ${JSON.stringify(name)} but holds ${content.length}`);
      if (crc32(content) !== entry.checksum) fail(`holds ${JSON.stringify(name)} with a wrong checksum`);
      return content;
    },
  };
}
