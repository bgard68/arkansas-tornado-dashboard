// Files that make gitleaks skip something while its result stays green. Nothing here
// needs one, so each is refused: a false positive is fixed in the file that causes it.

import { isBinaryFormat } from "./text-format.mjs";

const ROOT_ATTRIBUTES = ".gitattributes";

// gitleaks reads `git log -p`. An attribute that stops git from printing a file's text,
// or that stores something else in its place, hides the file from the scan.
const HIDES_TEXT = /^(?:-diff|binary|diff=.*|filter=.*)$/;
const EXTENSION_PATTERN = /^\*\.[a-z0-9]+$/i;

/** Rejects the files whose mere presence changes what is scanned. */
export function checkSuppressionFile(path) {
  const name = path.toLowerCase().split("/").at(-1);
  const isScannerConfig = name.startsWith(".gitleaks");
  const isNestedAttributes = name === ROOT_ATTRIBUTES && path !== ROOT_ATTRIBUTES;
  return isScannerConfig || isNestedAttributes ? [{ rule: "hides-from-secret-scan" }] : [];
}

/** Rejects lines in the root .gitattributes that hide anything but known binary formats. */
export function checkAttributes(path, text) {
  if (path !== ROOT_ATTRIBUTES) return [];
  return text.split("\n").flatMap((line, index) => {
    const [pattern, ...attributes] = line.trim().split(/\s+/);
    const isBinaryPattern = EXTENSION_PATTERN.test(pattern) && isBinaryFormat(pattern);
    if (pattern.startsWith("#") || isBinaryPattern) return [];
    return attributes.some((attribute) => HIDES_TEXT.test(attribute)) ? [{ rule: "hides-from-secret-scan", line: index + 1 }] : [];
  });
}
