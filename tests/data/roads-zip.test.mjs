// The ZIP reader takes an archive from the network, so it must refuse one that lies about itself.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { openZip } from '../../scripts/lib/zip.mjs';
import { zipOf } from './helpers/road-archive.mjs';

const LIMITS = { label: 'roads.zip', maxEntries: 4, maxBytes: 10_000 };
const TEXT = Buffer.from('Interstate 40 runs east and west. '.repeat(20));
const NOTE = Buffer.from('a short note');
const good = () => [{ name: 'a.txt', content: TEXT }, { name: 'b.txt', content: NOTE, stored: true }];
const open = (archive, limits = {}) => openZip(archive, { ...LIMITS, ...limits });
/** Opens the archive and reads its first file, which is where a lie about that file shows. */
const readFirst = (files, options) => open(zipOf(files, options)).read(files[0].name);

test('a packed and an unpacked file come back as they went in', () => {
  const zip = open(zipOf(good()));
  assert.deepEqual(zip.names, ['a.txt', 'b.txt']);
  assert.deepEqual(zip.read('a.txt'), TEXT);
  assert.deepEqual(zip.read('b.txt'), NOTE);
  assert.deepEqual(open(zipOf(good(), { comment: 'made for a test' })).read('b.txt'), NOTE);
});

test('an archive that is cut short is refused wherever the cut falls', () => {
  const archive = zipOf(good());
  for (const length of [0, 10, 21, 22, 100, archive.length - 23, archive.length - 1]) {
    assert.throws(() => open(archive.subarray(0, length)), /^Error: roads\.zip (is too short|has no end record)/, String(length));
  }
  assert.throws(() => open('not bytes'), /too short to be a ZIP file/);
  // Nor may anything follow the end record but the comment it announces.
  assert.throws(() => open(Buffer.concat([archive, Buffer.from('more')])), /has no end record/);
});

test('a file with a wrong checksum is refused', () => {
  assert.throws(() => readFirst([{ name: 'a.txt', content: TEXT, crc: 12345 }]), /holds "a\.txt" with a wrong checksum/);
  assert.throws(() => readFirst([{ name: 'a.txt', content: TEXT, stored: true, crc: 12345 }]), /wrong checksum/);
  const changed = zipOf([{ name: 'a.txt', content: TEXT, stored: true }]);
  changed[40] ^= 1; // one bit of the content
  assert.throws(() => open(changed).read('a.txt'), /wrong checksum/);
});

test('a file larger or smaller than the archive states is refused', () => {
  const states = (bytes, stored = false) => () => readFirst([{ name: 'a.txt', content: TEXT, bytes, stored }]);
  assert.throws(states(TEXT.length - 1), /states 679 bytes for "a\.txt" but holds 680/);
  assert.throws(states(TEXT.length - 100), /damaged or oversized data for "a\.txt"/);
  assert.throws(states(TEXT.length + 1), /states 681 bytes for "a\.txt" but holds 680/);
  assert.throws(states(TEXT.length - 1, true), /states 679 bytes/);
  assert.throws(states(TEXT.length + 1, true), /states 681 bytes/);
});

test('an archive that would unpack past the cap is refused before anything is unpacked', () => {
  // What it states: one file, or several together, larger than the cap.
  assert.throws(() => open(zipOf([{ name: 'a.txt', content: TEXT, bytes: 200_000_000 }])), /would unpack to more than 10000 bytes/);
  const many = ['a', 'b', 'c'].map((name) => ({ name, content: Buffer.alloc(4_000) }));
  assert.throws(() => open(zipOf(many)), /would unpack to more than 10000 bytes/);
  assert.equal(open(zipOf(many.slice(0, 2))).read('b').length, 4_000);
  // What it hides: five megabytes of zeros behind a stated ten bytes.
  const bomb = Buffer.alloc(5_000_000);
  assert.ok(deflateRawSync(bomb).length < 10_000);
  assert.throws(() => readFirst([{ name: 'a.txt', content: bomb, bytes: 10 }]), /damaged or oversized data for "a\.txt"/);
});

test('the number of files is limited', () => {
  const files = (count) => Array.from({ length: count }, (_, index) => ({ name: `${index}.txt`, content: NOTE }));
  assert.equal(open(zipOf(files(4))).names.length, 4);
  assert.throws(() => open(zipOf(files(5))), /lists 5 files; 1 to 4 are allowed/);
  assert.throws(() => open(zipOf([])), /lists 0 files/);
});

test('a file list that does not fit the archive is refused', () => {
  const lying = (end) => () => open(zipOf(good(), { end }));
  assert.throws(lying({ count: 3 }), /damaged file list at entry 3/);
  assert.throws(lying({ count: 1 }), /file list of another length than it states/);
  assert.throws(lying({ size: 5_000 }), /file list that runs past its end/);
  assert.throws(lying({ start: 5_000 }), /file list that runs past its end/);
  assert.throws(lying({ start: 0 }), /damaged file list at entry 1/);
  assert.throws(lying({ size: 40 }), /damaged file list at entry 1/);
  assert.throws(lying({ disk: 1 }), /one part of an archive in several files/);
  assert.throws(lying({ here: 1 }), /one part of an archive in several files/);
  assert.throws(lying({ count: 0xffff }), /ZIP64/);
  assert.throws(lying({ start: 0xffffffff }), /ZIP64/);
  assert.throws(() => open(zipOf([{ name: 'a.txt', content: TEXT, bytes: 0xffffffff }])), /ZIP64/);
  assert.throws(() => open(zipOf([{ name: 'a.txt', content: TEXT }, { name: 'a.txt', content: NOTE }])), /lists "a\.txt" twice/);
});

test('a file whose own header disagrees with the list, or lies outside the archive, is refused', () => {
  assert.throws(() => readFirst([{ name: 'a.txt', content: TEXT, localName: 'b.txt' }]), /describes "a\.txt" in two different ways/);
  assert.throws(() => readFirst([{ name: 'a.txt', content: TEXT, localMethod: 0 }]), /describes "a\.txt" in two different ways/);
  assert.throws(() => readFirst([{ name: 'a.txt', content: TEXT, stored: true, localMethod: 8 }]), /describes "a\.txt" in two different ways/);
  assert.throws(() => readFirst([{ name: 'a.txt', content: TEXT, offset: 3 }]), /has no header for "a\.txt"/);
  assert.throws(() => readFirst([{ name: 'a.txt', content: TEXT, offset: 100_000 }]), /has no header for "a\.txt"/);
  assert.throws(() => readFirst([{ name: 'a.txt', content: TEXT, packedBytes: 5_000 }]), /data for "a\.txt" that runs past its end/);
  // Two names for one stretch of data, which is how a small archive can claim to hold a lot.
  const twice = open(zipOf([{ name: 'a.txt', content: NOTE }, { name: 'b.txt', content: NOTE, offset: 0 }]));
  assert.deepEqual(twice.read('a.txt'), NOTE);
  assert.throws(() => twice.read('b.txt'), /describes "b\.txt" in two different ways/);
});

test('data that is damaged, encrypted or packed in an unknown way is refused', () => {
  assert.throws(() => readFirst([{ name: 'a.txt', content: TEXT, packed: Buffer.from('this is not deflated data') }]), /damaged or oversized data/);
  assert.throws(() => readFirst([{ name: 'a.txt', content: TEXT, packed: deflateRawSync(TEXT).subarray(0, 20) }]),
    (error) => /damaged or oversized data for "a\.txt"/.test(error.message) && error.cause.code === 'Z_BUF_ERROR');
  assert.throws(() => readFirst([{ name: 'a.txt', content: TEXT, flags: 1 }]), /holds "a\.txt" encrypted/);
  assert.throws(() => readFirst([{ name: 'a.txt', content: TEXT, method: 12 }]), /not supported \(method 12\)/);
});

test('asking for a file that is not there is an error, not an empty answer', () => {
  assert.throws(() => open(zipOf(good())).read('c.txt'), /roads\.zip does not hold "c\.txt"/);
  assert.throws(() => open(zipOf(good())).read('__proto__'), /does not hold/);
});
