// The gate end to end: what it reads from git, what it prints, how it exits.

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { CLEAN_ENV, GitSandbox, REPO_ROOT } from "./helpers/git-sandbox.mjs";

const TOKEN = ["gh", "p_", "a1B2".repeat(9)].join("");

test("passes a clean repository", (t) => {
  const sandbox = new GitSandbox(t);
  sandbox.copyFromRepo(".gitignore", ".gitattributes");
  sandbox.stage("README.md", "# Fine\n");
  sandbox.git("add", ".");
  const { status, output } = sandbox.runHygiene();
  assert.equal(status, 0, output);
  assert.match(output, /passed: 3 file/);
});

test("fails on a staged secret without printing it", (t) => {
  const sandbox = new GitSandbox(t);
  sandbox.stage("notes.txt", `first\n${TOKEN}\n`);
  const { status, output } = sandbox.runHygiene();
  assert.equal(status, 1);
  assert.match(output, /notes\.txt:2 {2}secret-content/);
  assert.ok(!output.includes(TOKEN));
});

test("reads what is staged, not what is on disk now", (t) => {
  const sandbox = new GitSandbox(t);
  sandbox.stage("notes.txt", `${TOKEN}\n`);
  sandbox.write("notes.txt", "cleaned up, but not staged\n");
  assert.equal(sandbox.runHygiene().status, 1);
});

test("still checks files that were committed earlier", (t) => {
  const sandbox = new GitSandbox(t);
  sandbox.stage("notes.txt", `${TOKEN}\n`);
  sandbox.git("commit", "--quiet", "--message", "sandbox");
  assert.equal(sandbox.runHygiene().status, 1);
});

test("fails on a force-added file that is ignored or sensitive", (t) => {
  const sandbox = new GitSandbox(t);
  sandbox.copyFromRepo(".gitignore");
  sandbox.stage(".claude/settings.json", "{}\n");
  sandbox.stage("coverage/report.txt", "x\n");
  const { status, output } = sandbox.runHygiene();
  assert.equal(status, 1);
  assert.match(output, /\.claude\/settings\.json {2}forbidden-name/);
  assert.match(output, /coverage\/report\.txt {2}ignored-file-tracked/);
});

test("finds CRLF that reached the repository", (t) => {
  const sandbox = new GitSandbox(t);
  sandbox.stage("a.js", "one\r\ntwo\r\n");
  const { status, output } = sandbox.runHygiene();
  assert.equal(status, 1);
  assert.match(output, /a\.js:1 {2}crlf-in-repository/);
});

test("fails, rather than passing, when it is not in a repository", (t) => {
  const sandbox = new GitSandbox(t);
  const result = spawnSync(process.execPath, [join(REPO_ROOT, "scripts", "check-hygiene.mjs")], {
    cwd: sandbox.parent,
    env: { ...CLEAN_ENV, GIT_CEILING_DIRECTORIES: sandbox.parent },
    encoding: "utf8",
  });
  assert.notEqual(result.status, 0);
});

test("fails, rather than passing, when no file is tracked or staged", (t) => {
  const { status, output } = new GitSandbox(t).runHygiene();
  assert.notEqual(status, 0);
  assert.match(output, /nothing was checked/);
});

/** The shell git runs hooks with: its own on Windows, wherever this test was started from. */
function findHookShell() {
  if (process.platform !== "win32") return "/bin/sh";
  const gitCore = execFileSync("git", ["--exec-path"], { encoding: "utf8" }).trim();
  return join(gitCore, "..", "..", "..", "usr", "bin", "sh.exe");
}

for (const [hook, tool] of [["pre-commit", "gitleaks"], ["commit-msg", "npm"]]) {
  test(`the ${hook} hook blocks the commit when ${tool} is missing`, (t) => {
    const sandbox = new GitSandbox(t);
    const withoutPath = Object.entries(CLEAN_ENV).filter(([name]) => name.toUpperCase() !== "PATH");
    const result = spawnSync(findHookShell(), [join(REPO_ROOT, ".githooks", hook), "message"], {
      cwd: sandbox.root,
      env: { ...Object.fromEntries(withoutPath), PATH: sandbox.parent },
      encoding: "utf8",
    });
    assert.equal(result.status, 1, result.error?.message);
    assert.ok(result.stderr.includes(`${tool} was not found, so the commit was not checked and is blocked`), result.stderr);
  });
}

test("the test run fails when a suite has no tests", (t) => {
  const { root } = new GitSandbox(t);
  mkdirSync(join(root, "scripts"));
  copyFileSync(join(REPO_ROOT, "scripts", "require-tests.mjs"), join(root, "scripts", "require-tests.mjs"));
  const run = () => spawnSync(process.execPath, [join(root, "scripts", "require-tests.mjs")], { encoding: "utf8" });
  for (const suite of ["data", "repo", "ui"]) {
    assert.equal(run().status, 1);
    mkdirSync(join(root, "tests", suite), { recursive: true });
    assert.ok(run().stderr.includes(`tests/${suite}`));
    writeFileSync(join(root, "tests", suite, "a.test.mjs"), "");
  }
  assert.equal(run().status, 0);
});
