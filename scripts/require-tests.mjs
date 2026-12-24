// Runs before the tests. `node --test` succeeds when its pattern matches no file, so a
// moved or deleted suite would look like a passing one.

import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SUITES = ["data", "repo", "ui"];

const tests = fileURLToPath(new URL("../tests/", import.meta.url));
const hasTests = (suite) =>
  existsSync(join(tests, suite)) && readdirSync(join(tests, suite), { recursive: true }).some((name) => name.endsWith(".test.mjs"));

const missing = SUITES.filter((suite) => !hasTests(suite));
if (missing.length > 0) {
  console.error(`No tests found in: ${missing.map((suite) => `tests/${suite}`).join(", ")}`);
  process.exitCode = 1;
}
