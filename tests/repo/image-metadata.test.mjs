// Text can hide in an image where a search does not see it, so an image may hold a
// picture and nothing else. The hidden text is assembled from pieces so that no
// scanner, ours included, flags this source file.

import assert from "node:assert/strict";
import { test } from "node:test";
import { crc32, deflateSync } from "node:zlib";
import { checkFile } from "../../scripts/hygiene/check-file.mjs";

const HIDDEN = ["someone", "example.com"].join("@");
const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function chunk(type, data = Buffer.alloc(0)) {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, checksum]);
}

// One grey pixel: width 1, height 1, 8 bits, greyscale
const HEADER = chunk("IHDR", Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 0, 0, 0, 0]));
const PIXELS = chunk("IDAT", deflateSync(Buffer.from([0, 128])));
const END = chunk("IEND");

const png = (...extra) => Buffer.concat([SIGNATURE, HEADER, ...extra, PIXELS, END]);
const check = (path, bytes) => checkFile({ path, mode: "100644", bytes });
const withKeyword = (...data) => Buffer.concat([Buffer.from("Comment\0", "latin1"), ...data]);

test("passes an image that holds only a picture", () => {
  assert.deepEqual(check("a.png", png()), []);
  assert.deepEqual(check("a.PNG", png(chunk("PLTE", Buffer.alloc(6)), chunk("tRNS", Buffer.alloc(2)))), []);
});

test("names readable text in an image by its own rule", () => {
  assert.deepEqual(check("a.png", png(chunk("tEXt", withKeyword(Buffer.from(HIDDEN))))), [{ rule: "email-address" }]);
});

const utf16 = Buffer.from(HIDDEN, "utf16le");
const REFUSED = {
  "UTF-16 text": png(chunk("tEXt", withKeyword(utf16))),
  "UTF-16 text in EXIF data": png(chunk("eXIf", utf16)),
  "compressed text": png(chunk("zTXt", withKeyword(Buffer.from([0]), deflateSync(Buffer.from(HIDDEN))))),
  "bytes after the end": Buffer.concat([png(), utf16]),
  "data in the end chunk": Buffer.concat([SIGNATURE, HEADER, PIXELS, chunk("IEND", utf16)]),
  "an oversized palette": png(chunk("PLTE", Buffer.alloc(256 * 3 + 1))),
  "a file cut short": png().subarray(0, -6),
  "no end chunk": Buffer.concat([SIGNATURE, HEADER, PIXELS]),
  "a chunk that claims more than the file holds": Buffer.concat([SIGNATURE, HEADER, Buffer.from([0, 0, 255, 255]), PIXELS.subarray(4), END]),
  "a wrong signature": png().subarray(1),
};

for (const [name, bytes] of Object.entries(REFUSED)) {
  test(`refuses an image with ${name}`, () => {
    assert.deepEqual(check("a.png", bytes), [{ rule: "image-metadata" }]);
  });
}

test("refuses binary formats that have no check of their own", () => {
  for (const path of ["a.jpg", "a.gif", "a.webp", "a.ico", "a.woff2", "a.pdf"]) {
    assert.deepEqual(check(path, png()), [{ rule: "unsupported-binary-format" }], path);
  }
});
