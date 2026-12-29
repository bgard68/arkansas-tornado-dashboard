// Builds small ZIP archives and shapefiles in memory for the roads tests. Every length and
// count a reader has to check can be set wrongly on purpose.
import { crc32, deflateRawSync } from 'node:zlib';
import { ROADS } from '../../../scripts/lib/config.mjs';

export const BASE = 'tl_2025_05_prisecroads';
export const NAD83 = 'GEOGCS["GCS_North_American_1983",DATUM["D_North_American_1983",SPHEROID["GRS_1980",6378137,298.257222101]],PRIMEM["Greenwich",0],UNIT["Degree",0.017453292519943295]]';

const numbers = (size, fields) => {
  const buffer = Buffer.alloc(size);
  for (const [offset, bytes, value] of fields) {
    if (bytes === 2) buffer.writeUInt16LE(value, offset);
    else buffer.writeUInt32LE(value, offset);
  }
  return buffer;
};

/**
 * A ZIP archive. Each file is { name, content } and is deflated unless `stored`. To build a
 * lying archive, a file may also state its own `crc`, `bytes` (unpacked size), `packedBytes`,
 * `method`, `flags`, `localName` and `localMethod` (the name and the method in its own
 * header), `offset` or `packed` data.
 * `end` overrides fields of the end record: disk, firstDisk, here, count, size, start.
 */
export function zipOf(files, { comment = '', end = {} } = {}) {
  const locals = [];
  const directory = [];
  let offset = 0;
  for (const file of files) {
    const packed = file.packed ?? (file.stored ? file.content : deflateRawSync(file.content));
    const method = file.method ?? (file.stored ? 0 : 8);
    const sizes = [file.crc ?? crc32(file.content), file.packedBytes ?? packed.length, file.bytes ?? file.content.length];
    const name = Buffer.from(file.name);
    const localName = Buffer.from(file.localName ?? file.name);
    const local = Buffer.concat([
      numbers(30, [[0, 4, 0x04034b50], [4, 2, 20], [6, 2, file.flags ?? 0], [8, 2, file.localMethod ?? method],
        [14, 4, sizes[0]], [18, 4, sizes[1]], [22, 4, sizes[2]], [26, 2, localName.length]]),
      localName, packed,
    ]);
    directory.push(Buffer.concat([
      numbers(46, [[0, 4, 0x02014b50], [4, 2, 20], [6, 2, 20], [8, 2, file.flags ?? 0], [10, 2, method],
        [16, 4, sizes[0]], [20, 4, sizes[1]], [24, 4, sizes[2]], [28, 2, name.length], [42, 4, file.offset ?? offset]]),
      name,
    ]));
    locals.push(local);
    offset += local.length;
  }
  const list = Buffer.concat(directory);
  const note = Buffer.from(comment);
  const record = numbers(22, [[0, 4, 0x06054b50], [4, 2, end.disk ?? 0], [6, 2, end.firstDisk ?? 0],
    [8, 2, end.here ?? end.count ?? files.length], [10, 2, end.count ?? files.length],
    [12, 4, end.size ?? list.length], [16, 4, end.start ?? offset], [20, 2, note.length]]);
  return Buffer.concat([...locals, list, record, note]);
}

/**
 * A .shp file of lines. Each line is a list of parts, each part a list of [lon, lat].
 * `change(buffer)` may damage the finished file; `shapeType` and `recordType` set the type
 * the file and each record state.
 */
export function shpOf(lines, { shapeType = 3, recordType = 3 } = {}) {
  const records = lines.map((parts, index) => {
    const points = parts.flat();
    const content = Buffer.alloc(44 + parts.length * 4 + points.length * 16);
    content.writeInt32LE(recordType, 0);
    content.writeInt32LE(parts.length, 36);
    content.writeInt32LE(points.length, 40);
    let first = 0;
    for (const [at, part] of parts.entries()) {
      content.writeInt32LE(first, 44 + at * 4);
      first += part.length;
    }
    for (const [at, [lon, lat]] of points.entries()) {
      content.writeDoubleLE(lon, 44 + parts.length * 4 + at * 16);
      content.writeDoubleLE(lat, 44 + parts.length * 4 + at * 16 + 8);
    }
    const header = Buffer.alloc(8);
    header.writeInt32BE(index + 1, 0);
    header.writeInt32BE(content.length / 2, 4);
    return Buffer.concat([header, content]);
  });
  const header = Buffer.alloc(100);
  const length = 100 + records.reduce((sum, record) => sum + record.length, 0);
  header.writeInt32BE(9994, 0);
  header.writeInt32BE(length / 2, 24);
  header.writeInt32LE(1000, 28);
  header.writeInt32LE(shapeType, 32);
  return Buffer.concat([header, ...records]);
}

/** The columns of the Census roads table: name, type and width in bytes. */
export const ROAD_COLUMNS = [['LINEARID', 'C', 22], ['FULLNAME', 'C', 100], ['RTTYP', 'C', 1], ['MTFCC', 'C', 5]];

/** A .dbf table. Each row is an object by column name; a missing value is blank. */
export function dbfOf(rows, columns = ROAD_COLUMNS, { endMark = true } = {}) {
  const rowBytes = 1 + columns.reduce((sum, [, , bytes]) => sum + bytes, 0);
  const header = Buffer.alloc(32);
  header[0] = 3;
  header.writeUInt32LE(rows.length, 4);
  header.writeUInt16LE(32 + columns.length * 32 + 1, 8);
  header.writeUInt16LE(rowBytes, 10);
  const fields = columns.map(([name, type, bytes]) => {
    const field = Buffer.alloc(32);
    field.write(name, 0, 'latin1');
    field.write(type, 11, 'latin1');
    field[16] = bytes;
    return field;
  });
  const body = rows.map((row) => Buffer.from(` ${columns.map(([name, , bytes]) => String(row[name] ?? '').padEnd(bytes)).join('')}`, 'latin1'));
  return Buffer.concat([header, ...fields, Buffer.from([0x0d]), ...body, ...(endMark ? [Buffer.from([0x1a])] : [])]);
}

/**
 * Names for the made-up roads of an archive that give none: `name(type, kind, index)`. In the
 * Census files nearly every interstate, U.S. highway and state highway is named after its
 * route, so these are too. The interstates take the numbers that Arkansas lists for its
 * interstates in turn, and the U.S. highways those it lists for U.S. highways, as only a
 * listed number is written on the map: see `listed` in scripts/lib/config.mjs. Each state
 * highway is a route of its own: the numbers run from 1 to 999 and then start again.
 */
function usualNames() {
  const { interstates, usHighways } = ROADS.labels.listed.AR;
  let [interstateCount, usHighwayCount] = [0, 0];
  return (type, kind, index) => {
    if (type === 'I' && kind === 'S1100') {
      interstateCount += 1;
      return `I- ${interstates[(interstateCount - 1) % interstates.length]}`;
    }
    if (type === 'U') {
      usHighwayCount += 1;
      return `US Hwy ${usHighways[(usHighwayCount - 1) % usHighways.length]}`;
    }
    return type === 'S' ? `State Hwy ${1 + (index % 999)}` : `Road ${index}`;
  };
}

/**
 * A roads archive like the Census ones. Each road is { type, kind, parts, name }: the route
 * type (RTTYP), the feature class (MTFCC), the line's parts as lists of [lon, lat], and the
 * name (FULLNAME), which may be left out: see usualNames.
 * `files` replaces or adds whole files by their ending, such as { '.prj': Buffer }, and
 * `entry` may change what the archive states about a file; see zipOf.
 */
export function roadsZip(roads, { base = BASE, files = {}, entry = (file) => file } = {}) {
  const usualName = usualNames();
  const content = {
    '.shp': shpOf(roads.map(({ parts }) => parts)),
    '.dbf': dbfOf(roads.map(({ type, kind, name }, index) => (
      { LINEARID: String(1100000000000 + index), FULLNAME: name ?? usualName(type, kind, index), RTTYP: type, MTFCC: kind }))),
    '.prj': Buffer.from(NAD83),
    ...files,
  };
  return zipOf(Object.entries(content).map(([ending, bytes]) => entry({ name: `${base}${ending}`, content: bytes })));
}
