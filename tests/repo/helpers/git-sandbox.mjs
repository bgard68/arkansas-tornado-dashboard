// A throwaway git repository in the system temp folder.

import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const REPO_ROOT = fileURLToPath(new URL("../../../", import.meta.url));

// Git sets GIT_DIR and GIT_INDEX_FILE for hooks. Inherited here, they would point
// these commands at the real repository instead of the sandbox.
export const CLEAN_ENV = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name)));

export class GitSandbox {
  constructor(t) {
    this.parent = mkdtempSync(join(tmpdir(), "hygiene-test-"));
    this.root = join(this.parent, "repo");
    mkdirSync(this.root);
    t.after(() => rmSync(this.parent, { recursive: true, force: true, maxRetries: 5 }));
    this.git("init", "--quiet", "--initial-branch=main");
    this.git("config", "user.name", "sandbox");
    this.git("config", "user.email", "sandbox@users.noreply.github.com");
    this.git("config", "commit.gpgsign", "false");
  }

  git(...args) {
    return execFileSync("git", args, { cwd: this.root, env: CLEAN_ENV, encoding: "utf8", stdio: "pipe" });
  }

  write(path, content) {
    const target = join(this.root, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }

  copyFromRepo(...paths) {
    for (const path of paths) copyFileSync(join(REPO_ROOT, path), join(this.root, path));
  }

  /** Writes a file and forces it into the index with exactly these bytes. */
  stage(path, content) {
    this.write(path, content);
    this.git("-c", "core.autocrlf=false", "-c", "core.safecrlf=false", "add", "--force", "--", path);
  }

  runHygiene() {
    const script = join(REPO_ROOT, "scripts", "check-hygiene.mjs");
    const result = spawnSync(process.execPath, [script], { cwd: this.root, env: CLEAN_ENV, encoding: "utf8" });
    return { status: result.status, output: result.stdout + result.stderr };
  }
}
