// What gets published: everything the page needs, and nothing it does not.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, matchesGlob, posix, relative } from "node:path";
import { after, before, test } from "node:test";
import { REPO_ROOT } from "./helpers/git-sandbox.mjs";

const WORKFLOW = ".github/workflows/pages.yml";

let sandbox;
let site;
let staged;

const stage = (root, target) => execFileSync(process.execPath, [join(root, "scripts", "stage-site.mjs"), target], { stdio: "pipe" });

const listFiles = (folder) => readdirSync(folder, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => relative(folder, join(entry.parentPath, entry.name)).replaceAll("\\", "/"));

before(() => {
  sandbox = mkdtempSync(join(tmpdir(), "site-test-"));
  site = join(sandbox, "site");
  stage(REPO_ROOT, site);
  staged = listFiles(site);
});

after(() => rmSync(sandbox, { recursive: true, force: true }));

const isLocal = (reference) => !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(reference);
const withoutQuery = (reference) => reference.replace(/[?#].*$/, "");

/** Local files an HTML or CSS file refers to, as paths from the site root. */
function localReferences(file) {
  const text = readFileSync(join(site, file), "utf8");
  const pattern = file.endsWith(".css")
    ? /url\(\s*["']?([^"')]+)["']?\s*\)|@import\s+["']([^"']+)["']/g
    : /\s(?:src|href)\s*=\s*["']([^"']+)["']/g;
  return [...text.matchAll(pattern)]
    .map((match) => (match[1] ?? match[2]).trim())
    .filter(isLocal)
    .map((reference) => posix.join(posix.dirname(file), withoutQuery(reference)));
}

function deployTriggers() {
  const text = readFileSync(join(REPO_ROOT, WORKFLOW), "utf8");
  const block = /\n {4}paths:\n((?: {6}- .+\n)+)/.exec(text);
  assert.ok(block, "pages.yml must have a paths list");
  return block[1].trim().split("\n").map((line) => line.replace(/^\s*- /, "").replace(/^["']|["']$/g, ""));
}

/** As GitHub decides it: the last pattern that matches wins, and "!" excludes. */
function triggersDeployment(path) {
  return deployTriggers().reduce((result, pattern) => {
    const excludes = pattern.startsWith("!");
    return matchesGlob(path, excludes ? pattern.slice(1) : pattern) ? !excludes : result;
  }, false);
}

test("every local file index.html uses is published", () => {
  const references = localReferences("index.html");
  assert.ok(references.includes("data/tornado-data.js"), "the page must load the data file");
  assert.deepEqual(references.filter((path) => !staged.includes(path)), []);
});

test("every local file a published stylesheet uses is published", () => {
  const missing = staged.filter((file) => file.endsWith(".css"))
    .flatMap((file) => localReferences(file).filter((path) => !staged.includes(path)));
  assert.deepEqual(missing, []);
});

test("nothing but site files is published", () => {
  const unexpected = staged.filter((path) => !/^(?:index\.html|assets\/.+|vendor\/leaflet\/.+|data\/tornado-data\.js)$/.test(path));
  assert.deepEqual(unexpected, []);
  assert.deepEqual(staged.filter((path) => path.split("/").some((part) => part.startsWith("."))), []);
  assert.ok(staged.includes("vendor/leaflet/LICENSE"), "Leaflet's licence must travel with it");
});

test("the deployment runs for exactly the files that are published", () => {
  assert.deepEqual(staged.filter((path) => !triggersDeployment(path)), []);
  const unused = deployTriggers().filter((pattern) => !pattern.startsWith("!") && pattern !== WORKFLOW
    && !staged.some((path) => matchesGlob(path, pattern)));
  assert.deepEqual(unused, []);
});

test("a change to a workflow, a test or a tool deploys nothing", () => {
  for (const path of [WORKFLOW, ".github/workflows/ci.yml", "tests/repo/site.test.mjs", "scripts/stage-site.mjs", "package.json"]) {
    assert.equal(triggersDeployment(path), false, path);
  }
});

test("documentation is neither published nor a reason to deploy", () => {
  for (const path of ["README.md", "docs/DATA.md", "assets/README.md", "assets/js/notes.md", "vendor/leaflet/NOTES.md"]) {
    assert.equal(triggersDeployment(path), false, path);
  }
  const root = join(sandbox, "project");
  cpSync(join(REPO_ROOT, "scripts", "stage-site.mjs"), join(root, "scripts", "stage-site.mjs"));
  cpSync(join(REPO_ROOT, "scripts", "site"), join(root, "scripts", "site"), { recursive: true });
  for (const path of ["index.html", "assets/a.js", "assets/README.md", "vendor/x/LICENSE", "vendor/x/Notes.MD", "data/tornado-data.js"]) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), "x\n");
  }
  stage(root, join(root, "out"));
  assert.deepEqual(listFiles(join(root, "out")).sort(), ["assets/a.js", "data/tornado-data.js", "index.html", "vendor/x/LICENSE"]);
});

test("staging refuses to add to an existing folder", () => {
  assert.throws(() => stage(REPO_ROOT, site), /already exists/);
});
