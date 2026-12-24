// What commits publish besides files. Hostile values are assembled from pieces so
// that no scanner, ours included, flags this source file.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { CLEAN_ENV, GitSandbox, REPO_ROOT } from "./helpers/git-sandbox.mjs";

const PERSONAL = ["someone", "example.com"].join("@");
const LOCAL_PATH = ["C:", "Users", "someone", "project"].join("\\");
const CO_AUTHOR = `Co-Authored-By: Claude <${["noreply", "anthropic.com"].join("@")}>`;

function check(cwd, ...args) {
  const script = join(REPO_ROOT, "scripts", "check-commits.mjs");
  const result = spawnSync(process.execPath, [script, ...args], { cwd, env: CLEAN_ENV, encoding: "utf8" });
  return { status: result.status, output: result.stdout + result.stderr };
}

function commit(sandbox, message, ...config) {
  sandbox.git(...config, "commit", "--quiet", "--allow-empty", "--message", message);
  return sandbox.git("rev-parse", "HEAD").slice(0, 12);
}

function assertRejected({ status, output }, line) {
  assert.equal(status, 1, output);
  assert.ok(output.split("\n").includes(line), output);
  assert.doesNotMatch(output, /someone/);
}

test("passes noreply identities and Claude's co-author line", (t) => {
  const sandbox = new GitSandbox(t);
  commit(sandbox, "first");
  commit(sandbox, `second\n\nWith a body.\n\n${CO_AUTHOR}`);
  const { status, output } = check(sandbox.root);
  assert.equal(status, 0, output);
  assert.match(output, /passed: 2 commit/);
});

test("rejects a personal address as author or committer, naming only the commit", (t) => {
  const sandbox = new GitSandbox(t);
  const id = commit(sandbox, "first", "-c", `user.email=${PERSONAL}`);
  commit(sandbox, "second");
  assertRejected(check(sandbox.root), `${id}  identity-not-noreply`);
});

test("rejects a personal address or a local path in a message", (t) => {
  const sandbox = new GitSandbox(t);
  const withAddress = commit(sandbox, `fix\n\nReported by ${PERSONAL}`);
  const withPath = commit(sandbox, `fix ${LOCAL_PATH}`);
  assertRejected(check(sandbox.root), `${withAddress}  email-address`);
  assertRejected(check(sandbox.root), `${withPath}  local-path`);
});

test("looks at every branch, not only the current one", (t) => {
  const sandbox = new GitSandbox(t);
  commit(sandbox, "first");
  sandbox.git("switch", "--quiet", "--create", "side");
  const id = commit(sandbox, `see ${LOCAL_PATH}`);
  sandbox.git("switch", "--quiet", "main");
  assertRejected(check(sandbox.root), `${id}  local-path`);
});

test("checks the tagger and the message of annotated tags", (t) => {
  const sandbox = new GitSandbox(t);
  commit(sandbox, "first");
  sandbox.git("tag", "lightweight");
  sandbox.git("tag", "--annotate", "--message", "Fine", "v1");
  const clean = check(sandbox.root);
  assert.equal(clean.status, 0, clean.output);
  assert.match(clean.output, /1 annotated tag/);

  sandbox.git("-c", `user.email=${PERSONAL}`, "tag", "--annotate", "--message", "Fine", "v2");
  sandbox.git("tag", "--annotate", "--message", `Built in ${LOCAL_PATH}`, "v3");
  const result = check(sandbox.root);
  const id = (name) => sandbox.git("rev-parse", name).slice(0, 12);
  assertRejected(result, `tag ${id("v2")}  identity-not-noreply`);
  assertRejected(result, `tag ${id("v3")}  local-path`);
});

test("fails instead of passing when it cannot see the history", (t) => {
  const sandbox = new GitSandbox(t);
  assert.notEqual(check(sandbox.root).status, 0, "no commits");
  commit(sandbox, "first");
  commit(sandbox, "second");
  const clone = join(sandbox.parent, "shallow");
  sandbox.git("clone", "--quiet", "--depth", "1", pathToFileURL(sandbox.root).href, clone);
  const { status, output } = check(clone);
  assert.notEqual(status, 0);
  assert.match(output, /shallow/);
});

test("checks the commit being made, before it exists", (t) => {
  const sandbox = new GitSandbox(t);
  const message = join(sandbox.parent, "message");
  writeFileSync(message, `Fine\n\n${CO_AUTHOR}\n`);
  assert.equal(check(sandbox.root, "--message", message).status, 0);

  writeFileSync(message, `See ${LOCAL_PATH}\n`);
  assertRejected(check(sandbox.root, "--message", message), "this commit  local-path");

  writeFileSync(message, "Fine\n");
  sandbox.git("config", "user.email", PERSONAL);
  assertRejected(check(sandbox.root, "--message", message), "this commit  identity-not-noreply");
});
