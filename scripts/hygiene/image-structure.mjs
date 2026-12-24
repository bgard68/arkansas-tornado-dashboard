// Images may hold a picture and nothing else. Metadata can be compressed or stored
// as UTF-16, where a text search does not see it, so it is refused, not searched.
// Text disguised as pixels or palette colors is not detected.

const PNG = /\.png$/i;
const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const FRAME = 12; // length, type and checksum around the data of every chunk

// The chunks that show the picture, and how many bytes of data each may have.
const PICTURE_CHUNKS = new Map([
  ["IHDR", 13], ["PLTE", 256 * 3], ["tRNS", 256], ["IDAT", Number.POSITIVE_INFINITY], ["IEND", 0],
]);

/** True when the file is whole picture chunks up to IEND, with nothing after it. */
function isOnlyAPicture(bytes) {
  if (!bytes.subarray(0, SIGNATURE.length).equals(SIGNATURE)) return false;
  let start = SIGNATURE.length;
  while (start + FRAME <= bytes.length) {
    const length = bytes.readUInt32BE(start);
    const type = bytes.toString("latin1", start + 4, start + 8);
    const end = start + FRAME + length;
    if (!PICTURE_CHUNKS.has(type) || length > PICTURE_CHUNKS.get(type)) return false;
    if (type === "IEND") return end === bytes.length;
    start = end;
  }
  return false; // the file ended, perhaps inside a chunk, before IEND
}

/** PNG is the only binary format in use. Another one needs its own check here first. */
export function checkImage(path, bytes) {
  if (!PNG.test(path)) return [{ rule: "unsupported-binary-format" }];
  return isOnlyAPicture(bytes) ? [] : [{ rule: "image-metadata" }];
}
