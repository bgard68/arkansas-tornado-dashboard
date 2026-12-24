// Proves that .gitattributes decides line endings on checkout, whatever
// core.autocrlf is set to on the machine that clones.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { CLEAN_ENV, GitSandbox } from "./helpers/git-sandbox.mjs";

const LF = "one\ntwo\n";
const CRLF = "one\r\ntwo\r\n";

const EXPECTED = {
  "index.html": LF,
  "assets/js/core.js": LF,
  "data/tornado-data.js": LF,
  "README.md": LF,
  LICENSE: LF,
  "run.sh": LF,
  ".githooks/pre-commit": LF,
  "run.ps1": CRLF,
  "run.cmd": CRLF,
  "run.bat": CRLF,
  // Vendored text keeps whatever it was published with.
  "vendor/lib/unix.js": LF,
  "vendor/lib/windows.js": CRLF,
  // Bytes that look like line endings inside a binary file survive.
  "logo.png": "\r\n\n\r\n",
};

for (const autocrlf of ["true", "input", "false"]) {
  test(`a clone with core.autocrlf=${autocrlf} gets the right endings`, (t) => {
    const sandbox = new GitSandbox(t);
    sandbox.git("config", "core.autocrlf", autocrlf);
    sandbox.copyFromRepo(".gitattributes");
    for (const [path, content] of Object.entries(EXPECTED)) sandbox.write(path, content);
    sandbox.git("add", ".");
    sandbox.git("commit", "--quiet", "--message", "sandbox");

    const clone = join(sandbox.parent, "clone");
    execFileSync("git", ["-c", `core.autocrlf=${autocrlf}`, "clone", "--quiet", sandbox.root, clone], { env: CLEAN_ENV });
    for (const [path, content] of Object.entries(EXPECTED)) {
      assert.equal(readFileSync(join(clone, path), "utf8"), content, path);
    }
  });
}
