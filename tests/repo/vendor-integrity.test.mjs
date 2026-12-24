// The bundled Leaflet must be byte for byte what its authors published.
//
// The hashes were computed from https://registry.npmjs.org/leaflet/-/leaflet-1.9.4.tgz
// after checking that archive against the registry's own integrity value:
// sha512-nxS1ynzJOmOlHp+iL3FyWqK89GtNL8U8rvlMOsQdTTssxZwCXh8N2NB3GDQOL+YR3XnWyZAxwQixURb+FA74PA==

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";
import { REPO_ROOT } from "./helpers/git-sandbox.mjs";

const PUBLISHED = {
  LICENSE: "53e8dc25862014e4324741ca18fbe3611e11d42ef69f59f86ea8c5389647d4cb",
  "leaflet.css": "a7837102824184820dfa198d1ebcd109ff6d0ff9a2672a074b9a1b4d147d04c6",
  "leaflet-src.js": "b4fa27bd78a8487450b75fb8ced591e66cffd4a1b55f7c87373557a6b3f680ba",
  "images/layers-2x.png": "066daca850d8ffbef007af00b06eac0015728dee279c51f3cb6c716df7c42edf",
  "images/layers.png": "1dbbe9d028e292f36fcba8f8b3a28d5e8932754fc2215b9ac69e4cdecf5107c6",
  "images/marker-icon-2x.png": "00179c4c1ee830d3a108412ae0d294f55776cfeb085c60129a39aa6fc4ae2528",
  "images/marker-icon.png": "574c3a5cca85f4114085b6841596d62f00d7c892c7b03f28cbfa301deb1dc437",
  "images/marker-shadow.png": "264f5c640339f042dd729062cfc04c17f8ea0f29882b538e3848ed8f10edb4da",
};
const REQUIRED = ["LICENSE", "leaflet.css", "leaflet-src.js"];

const VENDOR_ROOT = join(REPO_ROOT, "vendor");
const LEAFLET_ROOT = join(VENDOR_ROOT, "leaflet");

function listFiles(root) {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).replaceAll("\\", "/"));
}

test("nothing but Leaflet is vendored", () => {
  assert.deepEqual(readdirSync(VENDOR_ROOT), ["leaflet"]);
});

test("every vendored Leaflet file matches the published 1.9.4 release", () => {
  const files = listFiles(LEAFLET_ROOT);
  assert.deepEqual(REQUIRED.filter((name) => !files.includes(name)), []);
  for (const file of files) {
    const hash = createHash("sha256").update(readFileSync(join(LEAFLET_ROOT, file))).digest("hex");
    assert.equal(hash, PUBLISHED[file], file);
  }
});
