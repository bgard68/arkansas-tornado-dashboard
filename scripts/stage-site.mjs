// Copies the files the live site needs, and nothing else, into a new folder.
// Usage: node scripts/stage-site.mjs [folder]   (default: _site)

import { cpSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { SITE_PATHS, isDocument } from "./site/published-files.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const target = resolve(process.argv[2] ?? join(root, "_site"));

// Leftovers from an earlier run would be published too, so start from nothing.
if (existsSync(target)) throw new Error(`${target} already exists; remove it first`);

for (const path of SITE_PATHS) {
  cpSync(join(root, path), join(target, path), {
    recursive: true,
    errorOnExist: true,
    force: false,
    filter: (source) => !isDocument(source),
  });
}
console.log(`Staged ${SITE_PATHS.join(", ")}`);
