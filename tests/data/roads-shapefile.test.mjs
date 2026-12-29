// The shapefile readers take their bytes from an archive off the network, so a file that
// states one thing and holds another must be refused, with its name and what was wrong.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readDbfRows, readShpLines } from '../../scripts/lib/shapefile.mjs';
import { dbfOf, ROAD_COLUMNS, shpOf } from './helpers/road-archive.mjs';

const ROAD = [[-92.2896, 34.7465], [-92.2796, 34.7565], [-92.2696, 34.7565]];
const SPUR = [[-92.2796, 34.7565], [-92.2796, 34.7665]];
const shp = (buffer) => readShpLines(buffer, 'roads.shp');
const dbf = (buffer, wanted = ['RTTYP', 'MTFCC']) => readDbfRows(buffer, 'roads.dbf', wanted);
/** A copy of the bytes after `change` has damaged it. */
const damaged = (buffer, change) => {
  const copy = Buffer.from(buffer);
  return change(copy) ?? copy;
};
/** Where the first record of a .shp file starts, and where its points do when it has one part. */
const RECORD = 100;
const POINTS = RECORD + 8 + 44 + 4;

test('lines come back record by record and part by part, as [lon, lat]', () => {
  assert.deepEqual(shp(shpOf([[ROAD], [SPUR, ROAD]])), [[ROAD], [SPUR, ROAD]]);
  assert.deepEqual(shp(shpOf([])), []);
});

test('a file of another kind of shape is refused', () => {
  assert.throws(() => shp(shpOf([[ROAD]], { shapeType: 5 })), /^Error: roads\.shp holds shapes of type 5, not lines$/);
  assert.throws(() => shp(shpOf([[ROAD]], { recordType: 5 })), /roads\.shp holds something other than a line in record 1/);
  assert.throws(() => shp(shpOf([[ROAD], [SPUR]], { recordType: 0 })), /something other than a line in record 1/);
  assert.throws(() => shp(Buffer.from('<html>sorry</html>'.repeat(10))), /roads\.shp is not a shapefile/);
  assert.throws(() => shp(Buffer.alloc(50)), /is not a shapefile/);
  assert.throws(() => shp(damaged(shpOf([[ROAD]]), (file) => { file.writeInt32LE(999, 28); })), /is not a shapefile/);
});

test('a file or a record that runs past the end is refused', () => {
  const file = shpOf([[ROAD], [SPUR]]);
  assert.throws(() => shp(file.subarray(0, file.length - 16)), /states another length than it has/);
  assert.throws(() => shp(Buffer.concat([file, Buffer.alloc(8)])), /states another length than it has/);
  const withLength = (bytes, change) => damaged(bytes, (copy) => {
    change(copy);
    copy.writeInt32BE(copy.length / 2, 24);
  });
  // The file's stated length is made to fit, so only the record's own length is wrong.
  assert.throws(() => shp(withLength(file, (copy) => { copy.writeInt32BE(5_000, RECORD + 4); })), /has a record 1 that runs past its end/);
  assert.throws(() => shp(withLength(file, (copy) => { copy.writeInt32BE(-4, RECORD + 4); })), /has a record 1 that runs past its end/);
  assert.throws(() => shp(withLength(file.subarray(0, file.length - 16), () => {})), /has a record 2 that runs past its end/);
  assert.throws(() => shp(withLength(Buffer.concat([file, Buffer.alloc(4)]), () => {})), /ends inside the header of record 3/);
});

test('counts that do not fit the record are refused before they are used', () => {
  const file = shpOf([[ROAD]]);
  const withCounts = (parts, points) => damaged(file, (copy) => {
    copy.writeInt32LE(parts, RECORD + 8 + 36);
    copy.writeInt32LE(points, RECORD + 8 + 40);
  });
  for (const [parts, points] of [[1, 4], [1, 2], [2, 3], [0, 3], [1, 0x7fffffff], [0x7fffffff, 3], [-1, 3], [1, -3]]) {
    assert.throws(() => shp(withCounts(parts, points)), /states counts that do not fit its length in record 1/, `${parts}, ${points}`);
  }
  assert.throws(() => shp(shpOf([[[ROAD[0]]]])), /states counts that do not fit/);
  assert.throws(() => shp(shpOf([[ROAD, [SPUR[0]]]])), /has a part with fewer than two points in record 1/);
  assert.throws(() => shp(damaged(shpOf([[ROAD, SPUR]]), (copy) => { copy.writeInt32LE(4, RECORD + 8 + 44 + 4); })), /part with fewer than two points/);
  assert.throws(() => shp(damaged(file, (copy) => { copy.writeInt32LE(1, RECORD + 8 + 44); })), /part with fewer than two points/);
  assert.throws(() => shp(damaged(shpOf([[ROAD], [SPUR]]), (copy) => { copy.writeInt32BE(7, RECORD); })), /numbers record 1 as 7/);
});

test('a point that is not a number or not on the globe is refused', () => {
  const file = shpOf([[ROAD], [SPUR]]);
  for (const value of [NaN, Infinity, -Infinity, 180.0001, -181, 1e300]) {
    assert.throws(() => shp(damaged(file, (copy) => { copy.writeDoubleLE(value, POINTS); })), /roads\.shp has a point that is not on the globe in record 1/, String(value));
  }
  for (const value of [NaN, Infinity, 90.0001, -91]) {
    assert.throws(() => shp(damaged(file, (copy) => { copy.writeDoubleLE(value, POINTS + 16 + 8); })), /not on the globe in record 1/, String(value));
  }
  assert.throws(() => shp(shpOf([[ROAD], [[[-92, 34], [NaN, 34]]]])), /not on the globe in record 2/);
});

test('the rows of a table come back with the columns asked for, trimmed', () => {
  const table = dbfOf([{ FULLNAME: 'I- 40', RTTYP: 'I', MTFCC: 'S1100' }, { FULLNAME: 'Main St', MTFCC: 'S1200' }]);
  assert.deepEqual(dbf(table), [{ RTTYP: 'I', MTFCC: 'S1100' }, { RTTYP: '', MTFCC: 'S1200' }]);
  assert.deepEqual(dbf(table, ['FULLNAME']), [{ FULLNAME: 'I- 40' }, { FULLNAME: 'Main St' }]);
  assert.deepEqual(dbf(dbfOf([{ RTTYP: 'U' }], ROAD_COLUMNS, { endMark: false }), ['RTTYP']), [{ RTTYP: 'U' }]);
  assert.deepEqual(dbf(dbfOf([])), []);
});

test('a table without a wanted text column is refused, and the error lists what it has', () => {
  const other = dbfOf([{ NAME: 'x' }], [['NAME', 'C', 10], ['RTTYP', 'N', 1]]);
  assert.throws(() => dbf(other, ['MTFCC']), /^Error: roads\.dbf has no text column MTFCC; it has NAME, RTTYP$/);
  assert.throws(() => dbf(other, ['RTTYP']), /has no text column RTTYP/);
  assert.throws(() => dbf(other, ['toString']), /has no text column toString/);
});

test('a table that states more or fewer rows than it holds is refused', () => {
  const table = dbfOf([{ RTTYP: 'I' }, { RTTYP: 'U' }]);
  for (const count of [0, 1, 3, 0xffffffff]) {
    assert.throws(() => dbf(damaged(table, (copy) => { copy.writeUInt32LE(count, 4); })), new RegExp(`roads\\.dbf states ${count} rows but has another length`));
  }
  assert.throws(() => dbf(table.subarray(0, table.length - 40)), /states 2 rows but has another length/);
  assert.throws(() => dbf(Buffer.concat([table, Buffer.from('more')])), /states 2 rows but has another length/);
  assert.throws(() => dbf(damaged(table, (copy) => { copy[copy.length - 1] = 0x20; })), /states 2 rows but has another length/);
});

test('a damaged table is refused', () => {
  const table = dbfOf([{ RTTYP: 'I' }, { RTTYP: 'U' }]);
  const rowStart = 32 + ROAD_COLUMNS.length * 32 + 1;
  const rowBytes = 1 + ROAD_COLUMNS.reduce((sum, [, , bytes]) => sum + bytes, 0);
  assert.throws(() => dbf(Buffer.from('<html>sorry</html>'.repeat(10))), /roads\.dbf is not a dBASE table/);
  assert.throws(() => dbf(Buffer.alloc(10)), /is not a dBASE table/);
  assert.throws(() => dbf(damaged(table, (copy) => { copy[rowStart + rowBytes] = 0x2a; })), /has a deleted or damaged row 2/);
  for (const stated of [rowBytes - 1, rowBytes + 1, 0]) {
    assert.throws(() => dbf(damaged(table, (copy) => { copy.writeUInt16LE(stated, 10); })), /columns that do not add up to its row length/, String(stated));
  }
  for (const headerBytes of [0, 32, 100, 0xffff]) {
    assert.throws(() => dbf(damaged(table, (copy) => { copy.writeUInt16LE(headerBytes, 8); })), /damaged list of columns/, String(headerBytes));
  }
  assert.throws(() => dbf(damaged(table, (copy) => { copy[rowStart - 1] = 0; })), /damaged list of columns/);
  assert.throws(() => dbf(damaged(table, (copy) => { copy[32 + 16] = 0; })), /has a damaged column 1/);
  assert.throws(() => dbf(damaged(table, (copy) => { copy.write('FULLNAME', 0 + 32, 'latin1'); })), /has a damaged column 2/);
  assert.throws(() => dbf(damaged(table, (copy) => { copy.write('<b>', 32, 'latin1'); })), /has a damaged column 1/);
});
