// CodeQL reports nothing about what it leaves out, so a narrower scan looks just as
// green. These settings are what makes it read every file and run every query.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { REPO_ROOT } from "./helpers/git-sandbox.mjs";

const read = (path) => readFileSync(join(REPO_ROOT, path), "utf8");
const WORKFLOW = read(".github/workflows/codeql.yml");
const CONFIG = read(".github/codeql/codeql-config.yml");

test("CodeQL also reads files with very long lines", () => {
  const analyzeJob = WORKFLOW.slice(WORKFLOW.indexOf("\n  analyze:\n"));
  const environment = /\n {4}env:\n((?: {6}.+\n)+)/.exec(analyzeJob);
  assert.ok(environment, "the analyze job must have an env block");
  assert.match(environment[1], /^ {6}CODEQL_EXTRACTOR_JAVASCRIPT_ALLOW_MINIFIED_FILES: "true"$/m);
});

test("CodeQL scans both the JavaScript and the workflows", () => {
  const list = /^ {8}language: \[(.+)\]$/m.exec(WORKFLOW);
  assert.ok(list, "the matrix must list the languages");
  const languages = list[1].split(",").map((language) => language.trim());
  for (const language of ["javascript-typescript", "actions"]) assert.ok(languages.includes(language), language);
  assert.match(WORKFLOW, /^ +languages: \$\{\{ matrix\.language \}\}$/m);
});

test("neither the CodeQL configuration nor its workflow narrows the scan", () => {
  const narrowing = /^\s*(?:- )?["']?(?:paths|paths-ignore|query-filters|disable-default-queries)["']?\s*:/m;
  assert.doesNotMatch(CONFIG, narrowing);
  assert.doesNotMatch(WORKFLOW, narrowing);
  assert.match(CONFIG, /^ {2}- uses: security-and-quality$/m);
  assert.match(WORKFLOW, /^ +config-file: \.\/\.github\/codeql\/codeql-config\.yml$/m);
});
