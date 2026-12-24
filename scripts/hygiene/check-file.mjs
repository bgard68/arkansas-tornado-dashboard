// Decides which rule groups apply to one file, and runs them.

import { checkMode, checkSize } from "./file-metadata.mjs";
import { checkName } from "./file-names.mjs";
import { checkImage } from "./image-structure.mjs";
import { checkAttributes, checkSuppressionFile } from "./scan-suppression.mjs";
import { checkContent } from "./sensitive-content.mjs";
import { checkFormat, decodeText, isBinaryFormat } from "./text-format.mjs";

// Third-party files keep the bytes their authors published, so the format rules
// do not apply to them. Every other rule does.
const VENDOR = /^vendor\//;

function checkBytes(path, bytes, endingOnDisk) {
  if (bytes.length === 0) return [];
  if (isBinaryFormat(path)) {
    // Readable text is named by its own rule, without line numbers, which mean nothing
    // here. Only when there is none does the general rule about structure speak.
    const readable = checkContent(bytes.toString("latin1")).map(({ rule }) => ({ rule }));
    return readable.length > 0 ? readable : checkImage(path, bytes);
  }
  const text = decodeText(bytes);
  if (text === null) return [{ rule: "not-utf8-text" }];
  return [
    ...(VENDOR.test(path) ? [] : checkFormat(path, text, endingOnDisk)),
    ...checkAttributes(path, text),
    ...checkContent(text),
  ];
}

/**
 * @param {{path: string, mode: string, bytes: Buffer, endingOnDisk?: string}} file
 * @returns {{rule: string, line?: number}[]}
 */
export function checkFile({ path, mode, bytes, endingOnDisk }) {
  return [
    ...checkName(path),
    ...checkSuppressionFile(path),
    ...checkMode(path, mode),
    ...checkSize(path, bytes),
    ...checkBytes(path, bytes, endingOnDisk),
  ];
}
