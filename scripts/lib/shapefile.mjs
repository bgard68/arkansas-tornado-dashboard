// Reads the two halves of an ESRI shapefile of lines: the shapes (.shp) and their table (.dbf).
// Both come from outside, so each stated length and count is checked against the bytes there are.

const SHP_FILE_CODE = 9994;
const SHP_VERSION = 1000;
const SHP_HEADER_BYTES = 100;
const RECORD_HEADER_BYTES = 8;
const POLYLINE = 3;
/** Shape type, bounding box, number of parts and number of points. */
const POLYLINE_FIXED_BYTES = 44;

const DBF_VERSION = 3;
const DBF_HEADER_BYTES = 32;
const DBF_FIELD_BYTES = 32;
const DBF_FIELDS_END = 0x0d;
const DBF_FILE_END = 0x1a;
const DBF_RECORD_IN_USE = 0x20;

const failWith = (label) => (problem) => {
  throw new Error(`${label} ${problem}`);
};

function readPoints(buffer, start, count, fail, record) {
  const points = [];
  for (let index = 0; index < count; index += 1) {
    const [lon, lat] = [buffer.readDoubleLE(start + index * 16), buffer.readDoubleLE(start + index * 16 + 8)];
    // Also false for NaN and for either infinity.
    if (!(Math.abs(lon) <= 180 && Math.abs(lat) <= 90)) fail(`has a point that is not on the globe in record ${record}`);
    points.push([lon, lat]);
  }
  return points;
}

function readPolyline(buffer, start, bytes, fail, record) {
  if (bytes < POLYLINE_FIXED_BYTES || buffer.readInt32LE(start) !== POLYLINE) fail(`holds something other than a line in record ${record}`);
  const [partCount, pointCount] = [buffer.readInt32LE(start + 36), buffer.readInt32LE(start + 40)];
  // The counts are checked against the record's length before anything is read with them.
  if (partCount < 1 || pointCount < 2 || POLYLINE_FIXED_BYTES + partCount * 4 + pointCount * 16 !== bytes) {
    fail(`states counts that do not fit its length in record ${record}`);
  }
  const firsts = Array.from({ length: partCount }, (_, index) => buffer.readInt32LE(start + POLYLINE_FIXED_BYTES + index * 4));
  const ends = [...firsts.slice(1), pointCount];
  if (firsts[0] !== 0 || firsts.some((first, index) => ends[index] - first < 2)) fail(`has a part with fewer than two points in record ${record}`);
  const points = readPoints(buffer, start + POLYLINE_FIXED_BYTES + partCount * 4, pointCount, fail, record);
  return firsts.map((first, index) => points.slice(first, ends[index]));
}

/**
 * The lines of a .shp file: one entry per record, each a list of parts, each part a list of
 * [lon, lat] in degrees. `label` names the file in error messages.
 * @param {Buffer} buffer
 * @param {string} label
 * @returns {number[][][][]}
 */
export function readShpLines(buffer, label) {
  const fail = failWith(label);
  if (buffer.length < SHP_HEADER_BYTES || buffer.readInt32BE(0) !== SHP_FILE_CODE || buffer.readInt32LE(28) !== SHP_VERSION) {
    fail('is not a shapefile');
  }
  if (buffer.readInt32BE(24) * 2 !== buffer.length) fail('states another length than it has');
  if (buffer.readInt32LE(32) !== POLYLINE) fail(`holds shapes of type ${buffer.readInt32LE(32)}, not lines`);
  const records = [];
  let at = SHP_HEADER_BYTES;
  while (at < buffer.length) {
    const record = records.length + 1;
    if (at + RECORD_HEADER_BYTES > buffer.length) fail(`ends inside the header of record ${record}`);
    const bytes = buffer.readInt32BE(at + 4) * 2;
    if (buffer.readInt32BE(at) !== record) fail(`numbers record ${record} as ${buffer.readInt32BE(at)}`);
    if (bytes < 0 || at + RECORD_HEADER_BYTES + bytes > buffer.length) fail(`has a record ${record} that runs past its end`);
    records.push(readPolyline(buffer, at + RECORD_HEADER_BYTES, bytes, fail, record));
    at += RECORD_HEADER_BYTES + bytes;
  }
  return records;
}

/** The table's columns as a Map from name to { type, start, bytes } within one row. */
function readDbfFields(buffer, headerBytes, fail) {
  const fields = new Map();
  let start = 1; // after the byte that marks a row as in use or deleted
  for (let at = DBF_HEADER_BYTES; at + DBF_FIELD_BYTES < headerBytes; at += DBF_FIELD_BYTES) {
    const name = buffer.toString('latin1', at, at + 11).replace(/\0.*$/s, '');
    const bytes = buffer[at + 16];
    if (!/^\w+$/.test(name) || fields.has(name) || bytes === 0) fail(`has a damaged column ${fields.size + 1}`);
    fields.set(name, { type: String.fromCharCode(buffer[at + 11]), start, bytes });
    start += bytes;
  }
  return { fields, rowBytes: start };
}

/**
 * The rows of a .dbf table as objects holding the text columns named in `wanted`, trimmed.
 * The values are read as Latin-1, one character per byte, so a caller must check what it uses.
 * @param {Buffer} buffer
 * @param {string} label
 * @param {string[]} wanted
 * @returns {Record<string, string>[]}
 */
export function readDbfRows(buffer, label, wanted) {
  const fail = failWith(label);
  if (buffer.length < DBF_HEADER_BYTES + 1 || buffer[0] !== DBF_VERSION) fail('is not a dBASE table');
  const [rowCount, headerBytes, rowBytes] = [buffer.readUInt32LE(4), buffer.readUInt16LE(8), buffer.readUInt16LE(10)];
  if (headerBytes < DBF_HEADER_BYTES + 1 || headerBytes > buffer.length || (headerBytes - DBF_HEADER_BYTES - 1) % DBF_FIELD_BYTES !== 0
    || buffer[headerBytes - 1] !== DBF_FIELDS_END) fail('has a damaged list of columns');
  const { fields, rowBytes: summed } = readDbfFields(buffer, headerBytes, fail);
  if (summed !== rowBytes) fail('has columns that do not add up to its row length');
  const end = headerBytes + rowCount * rowBytes;
  const hasEndMark = buffer.length === end + 1 && buffer[end] === DBF_FILE_END;
  if (buffer.length !== end && !hasEndMark) fail(`states ${rowCount} rows but has another length`);
  const columns = wanted.map((name) => {
    const field = fields.get(name);
    if (field?.type !== 'C') fail(`has no text column ${name}; it has ${[...fields.keys()].join(', ')}`);
    return [name, field];
  });
  return Array.from({ length: rowCount }, (_, index) => {
    const at = headerBytes + index * rowBytes;
    if (buffer[at] !== DBF_RECORD_IN_USE) fail(`has a deleted or damaged row ${index + 1}`);
    return Object.fromEntries(columns.map(([name, { start, bytes }]) => [name, buffer.toString('latin1', at + start, at + start + bytes).trim()]));
  });
}
