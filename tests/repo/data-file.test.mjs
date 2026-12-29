// The data files run in every visitor's browser, but they are generated and very
// long, so ESLint skips them and GitHub folds their diffs. This keeps them from ever
// holding code: each must be one assignment of plain JSON and nothing else.

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { REPO_ROOT } from "./helpers/git-sandbox.mjs";

const PREFIX = "globalThis.TORNADO_DATA = ";
const SUFFIX = ";\n";

const ROADS_PREFIX = "globalThis.TORNADO_ROADS = ";

function parseDataFile(text, prefix = PREFIX) {
  assert.ok(text.startsWith(prefix), "must start with the assignment");
  assert.ok(text.endsWith(SUFFIX), "must end with the statement");
  return JSON.parse(text.slice(prefix.length, -SUFFIX.length));
}

test("the data file is one assignment of plain JSON", () => {
  const data = parseDataFile(readFileSync(join(REPO_ROOT, "data", "tornado-data.js"), "utf8"));
  assert.ok(Array.isArray(data.tornadoes) && data.tornadoes.length > 0);
});

test("so is the file of every other state", () => {
  const folder = join(REPO_ROOT, "assets", "data");
  const names = readdirSync(folder).filter((name) => name.startsWith("tornado-data-"));
  assert.equal(names.length, 6);
  for (const name of names) {
    const data = parseDataFile(readFileSync(join(folder, name), "utf8"));
    assert.ok(Array.isArray(data.tornadoes) && data.tornadoes.length > 0, name);
  }
});

test("so is the roads file of every state, and the folder holds nothing else", () => {
  const folder = join(REPO_ROOT, "assets", "data");
  const all = readdirSync(folder);
  const names = all.filter((name) => name.startsWith("roads-"));
  assert.equal(names.length, 7);
  assert.equal(all.length, 6 + 7, "a file that is neither tornado data nor roads");
  for (const name of names) {
    const data = parseDataFile(readFileSync(join(folder, name), "utf8"), ROADS_PREFIX);
    assert.ok(Array.isArray(data.lines) && data.lines.length > 0, name);
  }
});

test("anything added to it would be noticed", () => {
  const hostile = [
    `${PREFIX}{"a":1};alert(1);\n`, `${PREFIX}{"a":1};\nalert(1);\n`, `alert(1);${PREFIX}{"a":1};\n`,
    `${PREFIX}{"a":alert(1)};\n`, `${PREFIX}{a:1};\n`, `${PREFIX}(alert(1),{});\n`, `${PREFIX}{"a":1}/* x */;\n`,
  ];
  for (const text of hostile) assert.throws(() => parseDataFile(text), undefined, text);
});
