// The gitleaks commands in package.json, run against sandbox repositories with a
// made-up secret that gitleaks, and not our own rules, has to find. Needs gitleaks:
// without it these tests fail, because a skipped scan would look like a clean one.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { CLEAN_ENV, GitSandbox, REPO_ROOT } from "./helpers/git-sandbox.mjs";

const { scripts } = JSON.parse(readFileSync(join(REPO_ROOT, "package.json"), "utf8"));
const FAKE_TOKEN = ["dop", "_v1_", "a1b2c3d4".repeat(8)].join("");
const SECRET_LINE = `value ${FAKE_TOKEN}\n`;

function run(scriptName, sandbox) {
  const result = spawnSync(scripts[scriptName], { cwd: sandbox.root, env: CLEAN_ENV, encoding: "utf8", shell: true });
  return { status: result.status, output: result.stdout + result.stderr };
}

function assertFound({ status, output }) {
  assert.equal(status, 1, output);
  assert.match(output, /leaks found: \d/);
  assert.ok(!output.includes(FAKE_TOKEN), "the secret must not be printed");
}

function sandboxWithCommit(t) {
  const sandbox = new GitSandbox(t);
  sandbox.stage("a.txt", "fine\n");
  sandbox.git("commit", "--quiet", "--message", "first");
  return sandbox;
}

test("passes a clean history", (t) => {
  const { status, output } = run("check:secrets", sandboxWithCommit(t));
  assert.equal(status, 0, output);
  assert.match(output, /no leaks found/);
});

test("finds a secret that a later commit removed", (t) => {
  const sandbox = sandboxWithCommit(t);
  sandbox.stage("notes.txt", SECRET_LINE);
  sandbox.git("commit", "--quiet", "--message", "add");
  sandbox.stage("notes.txt", "gone\n");
  sandbox.git("commit", "--quiet", "--message", "remove");
  assertFound(run("check:secrets", sandbox));
});

test("finds a secret on another branch", (t) => {
  const sandbox = sandboxWithCommit(t);
  sandbox.git("switch", "--quiet", "--create", "side");
  sandbox.stage("notes.txt", SECRET_LINE);
  sandbox.git("commit", "--quiet", "--message", "add");
  sandbox.git("switch", "--quiet", "main");
  assertFound(run("check:secrets", sandbox));
});

test("finds a secret that exists only in a merge commit", (t) => {
  const sandbox = sandboxWithCommit(t);
  sandbox.git("switch", "--quiet", "--create", "side");
  sandbox.stage("b.txt", "side\n");
  sandbox.git("commit", "--quiet", "--message", "side");
  sandbox.git("switch", "--quiet", "main");
  sandbox.stage("c.txt", "main\n");
  sandbox.git("commit", "--quiet", "--message", "main");
  sandbox.git("merge", "--quiet", "--no-commit", "--no-ff", "side");
  sandbox.stage("notes.txt", SECRET_LINE);
  sandbox.git("commit", "--quiet", "--message", "merge");
  assertFound(run("check:secrets", sandbox));
});

test("finds a secret that .gitattributes hides from diffs", (t) => {
  const sandbox = sandboxWithCommit(t);
  sandbox.stage("sub/.gitattributes", "* -diff\n");
  sandbox.stage("sub/notes.txt", SECRET_LINE);
  sandbox.git("commit", "--quiet", "--message", "hidden");
  assertFound(run("check:secrets", sandbox));
});

test("a comment in the file cannot switch the scan off", (t) => {
  const sandbox = sandboxWithCommit(t);
  sandbox.stage("notes.txt", `value ${FAKE_TOKEN} gitleaks:allow\n`);
  assertFound(run("check:secrets:staged", sandbox));
  sandbox.git("commit", "--quiet", "--message", "allowed");
  assertFound(run("check:secrets", sandbox));
});

test("the staged scan passes clean changes", (t) => {
  const sandbox = sandboxWithCommit(t);
  sandbox.stage("b.txt", "also fine\n");
  const { status, output } = run("check:secrets:staged", sandbox);
  assert.equal(status, 0, output);
});
