// data/tornado-data.js runs in every visitor's browser, but it is generated and very
// long, so ESLint skips it and GitHub folds its diff. This keeps it from ever
// holding code: it must be one assignment of plain JSON and nothing else.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { REPO_ROOT } from "./helpers/git-sandbox.mjs";

const PREFIX = "globalThis.TORNADO_DATA = ";
const SUFFIX = ";\n";

function parseDataFile(text) {
  assert.ok(text.startsWith(PREFIX), "must start with the assignment");
  assert.ok(text.endsWith(SUFFIX), "must end with the statement");
  return JSON.parse(text.slice(PREFIX.length, -SUFFIX.length));
}

test("the data file is one assignment of plain JSON", () => {
  const data = parseDataFile(readFileSync(join(REPO_ROOT, "data", "tornado-data.js"), "utf8"));
  assert.ok(Array.isArray(data.tornadoes) && data.tornadoes.length > 0);
});

test("anything added to it would be noticed", () => {
  const hostile = [
    `${PREFIX}{"a":1};alert(1);\n`, `${PREFIX}{"a":1};\nalert(1);\n`, `alert(1);${PREFIX}{"a":1};\n`,
    `${PREFIX}{"a":alert(1)};\n`, `${PREFIX}{a:1};\n`, `${PREFIX}(alert(1),{});\n`, `${PREFIX}{"a":1}/* x */;\n`,
  ];
  for (const text of hostile) assert.throws(() => parseDataFile(text), undefined, text);
});
