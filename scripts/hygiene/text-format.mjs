// How text files must be stored: UTF-8 without a byte order mark, LF in the
// repository, a final newline, and the right line endings on disk.

const CRLF_ON_DISK = /\.(?:bat|cmd|ps1|psm1|psd1)$/i;
const BINARY_FORMAT = /\.(?:png|jpe?g|gif|webp|avif|ico|woff2?|ttf|otf|pdf)$/i;

/** The only formats that may be stored as something other than text. */
export const isBinaryFormat = (path) => BINARY_FORMAT.test(path);

/** 1-based line number of a position in the text. */
export const lineAt = (text, index) => text.slice(0, index).split("\n").length;

/** The bytes as UTF-8 text, or null when they are not valid UTF-8 text. */
export function decodeText(bytes) {
  if (bytes.includes(0)) return null;
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch (error) {
    // The decoder throws a TypeError for invalid UTF-8. That is an answer, not a
    // fault: the caller reports the file. Anything else is rethrown.
    if (error instanceof TypeError) return null;
    throw error;
  }
}

/**
 * @param {string} path
 * @param {string} text the stored content, not empty
 * @param {string} [endingOnDisk] "lf", "crlf" or "mixed", as `git ls-files --eol` reports it
 */
export function checkFormat(path, text, endingOnDisk) {
  const findings = [];
  if (text.startsWith("\uFEFF")) findings.push({ rule: "byte-order-mark", line: 1 });
  if (text.includes("\r")) findings.push({ rule: "crlf-in-repository", line: lineAt(text, text.indexOf("\r")) });
  if (!text.endsWith("\n")) findings.push({ rule: "no-final-newline", line: lineAt(text, text.length) });

  const wrongEnding = CRLF_ON_DISK.test(path) ? "lf" : "crlf";
  if (endingOnDisk === wrongEnding || endingOnDisk === "mixed") {
    findings.push({ rule: "wrong-line-endings-on-disk" });
  }
  return findings;
}
