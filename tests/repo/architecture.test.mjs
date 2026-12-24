// Dependencies point inward: the page's logic (TornadoCore) knows nothing about
// the interface (TornadoUI) or the browser. ESLint enforces that file by file.
// These tests cover what ESLint cannot see: that no pure file escapes its list,
// that the rules really fire, and that index.html loads the layers in order. The
// order of the views among themselves is not checked here.

import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createContext, runInContext } from "node:vm";
import { ESLint } from "eslint";
import { PURE_PAGE_MODULES } from "../../eslint.config.js";
import { REPO_ROOT } from "./helpers/git-sandbox.mjs";

const read = (path) => readFileSync(join(REPO_ROOT, path), "utf8");
const pageScripts = readdirSync(join(REPO_ROOT, "assets/js"), { recursive: true })
  .map((name) => `assets/js/${name.replaceAll("\\", "/")}`)
  .filter((path) => path.endsWith(".js"));

const linter = new ESLint({ cwd: REPO_ROOT });

async function rulesBrokenBy(code, filePath) {
  const [result] = await linter.lintText(code, { filePath: join(REPO_ROOT, filePath) });
  return result.messages.map((message) => message.ruleId);
}

test("every file that adds to TornadoCore is held to the pure rules", () => {
  const addsToCore = pageScripts.filter((path) => /globalThis\.TornadoCore\s*\?\?=/.test(read(path)));
  assert.deepEqual(addsToCore.sort(), [...PURE_PAGE_MODULES].sort());
});

test("pure page modules cannot reach the browser or the interface", async () => {
  for (const code of ["document.title;", "fetch('x');", "setTimeout(() => {}, 1);", "localStorage.clear();"]) {
    assert.ok((await rulesBrokenBy(code, "assets/js/core.js")).includes("no-undef"), code);
  }
  for (const code of ["globalThis.document.title;", "globalThis['fetch']('x');", "globalThis.TornadoUI.start();"]) {
    assert.ok((await rulesBrokenBy(code, "assets/js/core.js")).includes("no-restricted-syntax"), code);
  }
});

test("hygiene and site rules cannot reach files, git or the network", async () => {
  for (const file of ["scripts/hygiene/file-names.mjs", "scripts/site/request-path.mjs"]) {
    for (const name of ["node:fs", "fs", "node:child_process", "node:https", "../check-hygiene.mjs"]) {
      const broken = await rulesBrokenBy(`import * as x from "${name}";\nexport default x;\n`, file);
      assert.deepEqual(broken, ["no-restricted-imports"], `${file}: ${name}`);
    }
  }
});

test("nothing can build HTML from strings or swallow an error silently", async () => {
  const samples = {
    "document.body.innerHTML = 'x';": "no-restricted-syntax",
    "document.body['outerHTML'] = 'x';": "no-restricted-syntax",
    "document.body.insertAdjacentHTML('beforeend', 'x');": "no-restricted-syntax",
    "document.write('x');": "no-restricted-properties",
    "eval('x');": "no-eval",
    "try { document.title; } catch {}": "no-empty",
  };
  for (const [code, rule] of Object.entries(samples)) {
    assert.ok((await rulesBrokenBy(code, "assets/js/dom.js")).includes(rule), code);
  }
});

test("only scripts/lib/files.mjs touches files, and libraries do not import entry scripts", async () => {
  const importing = (name) => `import * as x from "${name}";\nexport default x;\n`;
  for (const name of ["node:fs", "node:fs/promises", "fs", "node:child_process", "node:https", "../build-data.mjs"]) {
    assert.deepEqual(await rulesBrokenBy(importing(name), "scripts/lib/geometry.mjs"), ["no-restricted-imports"], name);
  }
  assert.deepEqual(await rulesBrokenBy("export default () => fetch('x');\n", "scripts/lib/geometry.mjs"), ["no-restricted-globals"]);
  assert.deepEqual(await rulesBrokenBy(importing("node:fs/promises"), "scripts/lib/files.mjs"), []);
});

test("only a listed pure module can add to TornadoCore", async () => {
  const samples = [
    "globalThis.TornadoCore ??= {};",
    "globalThis.TornadoCore.sneaky = () => document.title;",
    "Object.assign(globalThis.TornadoCore, { sneaky: () => document.title });",
    "(() => { const Core = globalThis.TornadoCore; Core.sneaky = 1; })();",
    "(() => { const Core = globalThis.TornadoCore; Object.assign(Core, { sneaky: 1 }); })();",
  ];
  for (const code of samples) {
    assert.deepEqual(await rulesBrokenBy(code, "assets/js/charts.js"), ["no-restricted-syntax"], code);
  }
  assert.deepEqual(await rulesBrokenBy("globalThis.TornadoCore.efLabel(1);", "assets/js/charts.js"), []);
});

test("logic and data rules cannot read the clock or use random numbers", async () => {
  for (const path of ["assets/js/core.js", "scripts/lib/time.mjs"]) {
    for (const code of ["Date.now();", "new Date();", "Math.random();"]) {
      assert.deepEqual(await rulesBrokenBy(code, path), ["no-restricted-syntax"], `${path}: ${code}`);
    }
    assert.deepEqual(await rulesBrokenBy("new Date(0);", path), [], path);
  }
});

// The page's scripts share globals, so a script may only use at load time what an
// earlier one has set. These are the layers, in the order index.html must load them.
const LOAD_LAYERS = [
  (path) => path === "assets/js/theme.js", // applies the colors before the page is drawn
  (path) => path === "vendor/leaflet/leaflet-src.js" || path === "data/tornado-data.js",
  (path) => PURE_PAGE_MODULES.includes(path),
  (path) => path === "assets/js/dom.js", // the views take its helpers while they load
  (path) => path.startsWith("assets/js/") && path !== "assets/js/app.js",
  (path) => path === "assets/js/app.js", // starts the page, so everything must be there
];
const layerOf = (path) => LOAD_LAYERS.findIndex((belongs) => belongs(path));

// HTML ignores the case of tags and attributes, so <SCRIPT SRC="..."> counts as well.
const scriptTags = () => [...read("index.html").matchAll(/<script\b[^>]*>/gi)].map(([tag]) => ({
  tag, path: /\ssrc="(?:\.\/)?([^"]+)"/i.exec(tag)?.[1] ?? "(inline)",
}));

test("index.html loads every script once, layer by layer", () => {
  const loaded = scriptTags().map(({ path }) => path);
  assert.deepEqual([...loaded].sort(), [...pageScripts, "data/tornado-data.js", "vendor/leaflet/leaflet-src.js"].sort());
  assert.deepEqual(loaded, loaded.toSorted((a, b) => layerOf(a) - layerOf(b)));
});

test("every script but the theme is deferred, so the browser keeps their order", () => {
  const wrong = scriptTags().filter(({ tag, path }) => {
    const deferred = /\sdefer(?=[\s>])/.test(tag) && !/\s(?:async|type)\b/i.test(tag);
    return deferred === (path === "assets/js/theme.js");
  });
  assert.deepEqual(wrong, []);
});

test("the logic loads in the page's order with no browser at all", () => {
  const context = createContext({ URL });
  for (const { path } of scriptTags().filter((script) => PURE_PAGE_MODULES.includes(script.path))) {
    runInContext(read(path), context, { filename: path });
  }
  assert.equal(typeof context.TornadoCore.validateData, "function");
});
