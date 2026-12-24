// The local server against hostile requests. It runs from a copy in a temporary
// folder with files around it that must never be served. Requests go over a raw
// socket, because HTTP clients tidy up a path like "/../x" before sending it.

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import { networkInterfaces, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, test } from "node:test";
import { REPO_ROOT } from "./helpers/git-sandbox.mjs";

const START_LIMIT_MS = 15_000;
const PRIVATE = "must-never-be-served";
const FILES = {
  "index.html": "<!doctype html><title>home</title>",
  "assets/app.js": "'script';",
  "assets/app.css": "a{}",
  "assets/icon.svg": "<svg/>",
  "assets/image.PNG": "png",
  "assets/data.bin": "bin",
  "assets/large.bin": "x".repeat(20 * 1024 * 1024),
  "node_modules/tool/index.js": PRIVATE,
  "../site #1! 100%-sibling/a.txt": PRIVATE,
  ".cache/manifest.json": PRIVATE,
  "assets/NOTES.md": PRIVATE,
  "assets/.hidden": PRIVATE,
  "assets/.git/config": PRIVATE,
  "assets/LICENSE": "licence",
  "data/tornado-data.js": "'data';",
  "data/notes.txt": PRIVATE,
  "index.html.bak": PRIVATE,
  "assets-private/a.txt": PRIVATE,
  ".env": PRIVATE,
  "package.json": PRIVATE,
};

let parent;
let root;
let server;
let port;

function startServer(...args) {
  const child = spawn(process.execPath, [join(root, "scripts", "serve.mjs"), ...args]);
  child.output = "";
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => { child.output += chunk; });
  return child;
}

function waitForPort(child) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`the server gave no 127.0.0.1 address: ${child.output}`)), START_LIMIT_MS);
    child.stdout.on("data", () => {
      const match = /http:\/\/127\.0\.0\.1:(\d+)\//.exec(child.output);
      if (!match) return;
      clearTimeout(timer);
      resolve(Number(match[1]));
    });
    child.once("exit", () => {
      clearTimeout(timer);
      reject(new Error(`the server stopped: ${child.output}`));
    });
  });
}

/** Sends exactly these bytes and returns the whole answer. */
function sendRaw(text) {
  return new Promise((resolve, reject) => {
    const socket = connect(port, "127.0.0.1", () => socket.write(text, "latin1"));
    let reply = "";
    socket.setEncoding("latin1");
    socket.setTimeout(5_000, () => socket.destroy(new Error("no answer")));
    socket.on("data", (chunk) => { reply += chunk; });
    socket.on("error", reject);
    socket.on("close", () => {
      const [head, ...body] = reply.split("\r\n\r\n");
      resolve({ status: Number(head.split(" ")[1]), head: head.toLowerCase(), body: body.join("\r\n\r\n") });
    });
  });
}

const request = (target, { method = "GET", host = `127.0.0.1:${port}` } = {}) =>
  sendRaw(`${method} ${target} HTTP/1.1\r\nHost: ${host}\r\nConnection: close\r\n\r\n`);

before(async () => {
  parent = mkdtempSync(join(tmpdir(), "serve-test-"));
  root = join(parent, "site #1! 100%"); // the project path may hold characters that mean something in a URL
  for (const [path, content] of Object.entries(FILES)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  cpSync(join(REPO_ROOT, "scripts", "serve.mjs"), join(root, "scripts", "serve.mjs"));
  cpSync(join(REPO_ROOT, "scripts", "site"), join(root, "scripts", "site"), { recursive: true });
  writeFileSync(join(parent, "outside.txt"), PRIVATE);
  mkdirSync(join(parent, "outside"));
  writeFileSync(join(parent, "outside", "a.txt"), PRIVATE);
  // Junctions need no special rights on Windows; elsewhere the type is ignored.
  symlinkSync(join(parent, "outside"), join(root, "assets", "link-out"), "junction");
  symlinkSync(join(root, "data"), join(root, "assets", "link-in"), "junction");
  symlinkSync(join(root, "assets"), join(root, "assets", "loop"), "junction"); // following it would never end
  symlinkSync(join(parent, "outside"), join(root, "vendor"), "junction"); // a whole site folder as a link

  server = startServer("--port", "0");
  port = await waitForPort(server);
});

after(() => {
  server?.kill();
  rmSync(parent, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

test("serves the site with the right types", async () => {
  const expected = {
    "/": ["text/html; charset=utf-8", FILES["index.html"]],
    "/index.html?x=1": ["text/html; charset=utf-8", FILES["index.html"]],
    "/assets/app.js": ["text/javascript; charset=utf-8", FILES["assets/app.js"]],
    "/assets/app.css": ["text/css; charset=utf-8", FILES["assets/app.css"]],
    "/assets/icon.svg": ["image/svg+xml", FILES["assets/icon.svg"]],
    "/assets/image.PNG": ["image/png", FILES["assets/image.PNG"]],
    "/assets/data.bin": ["application/octet-stream", FILES["assets/data.bin"]],
    "/assets/LICENSE": ["text/plain; charset=utf-8", FILES["assets/LICENSE"]],
    "/data/tornado-data.js": ["text/javascript; charset=utf-8", FILES["data/tornado-data.js"]],
  };
  for (const [target, [type, body]] of Object.entries(expected)) {
    const reply = await request(target);
    assert.equal(reply.status, 200, target);
    assert.ok(reply.head.includes(`\r\ncontent-type: ${type}\r\n`), target);
    assert.ok(reply.head.includes("\r\nx-content-type-options: nosniff"), target);
    assert.equal(reply.body, body, target);
  }
});

test("HEAD answers like GET without the content", async () => {
  const reply = await request("/", { method: "HEAD" });
  assert.equal(reply.status, 200);
  assert.ok(reply.head.includes(`content-length: ${FILES["index.html"].length}`));
  assert.equal(reply.body, "");
});

const HOSTILE = {
  400: [
    "/../outside.txt", "/assets/../../outside.txt", "/assets/../.env", "/./index.html",
    "/%2e%2e/outside.txt", "/%2E%2E%2Foutside.txt", "/assets/%2e%2e%2f%2e%2e%2foutside.txt", "/..%2foutside.txt",
    "/..\\outside.txt", "/assets\\app.js", "/..%5coutside.txt", "/assets/..%5c..%5coutside.txt",
    "//outside.txt", "//example.com/a", "/assets//app.js", "/assets/",
    "/.env", "/.git/config", "/assets/.hidden", "/assets/.git/config", "/%2eenv",
    "/index.html%00", "/index.html%00.png", "/assets/%0d%0aX-Injected:%20yes", "/%1b[31m",
    "/%", "/%zz", "/%c0%ae%c0%ae/outside.txt", "/%ff", "/%E0%A4%A", "/%00",
    "/C:/Windows/win.ini", "/index.html::$DATA", "/index.html:stream",
    "index.html", "*", "http://127.0.0.1/index.html", "http://evil.example/", "//host/share",
    "/.cache/manifest.json", "/../site%20%231!%20100%25-sibling/a.txt",
  ],
  404: [
    "/node_modules/tool/index.js", "/index.html%20", "/assets/CON", "/assets/NUL", "/assets/nul.js",
    "/package.json", "/scripts/serve.mjs", "/data", "/data/notes.txt", "/assets", "/index.html.bak", "/assets-private/a.txt",
    "/missing.html", "/assets/missing.js", "/index.html/x",
    "/%252e%252e/outside.txt", "/assets/%252e%252e/%252e%252e/outside.txt",
    "/vendor/a.txt", "/assets/link-out/a.txt", "/assets/loop/app.js", "/assets/NOTES.md", "/assets/link-in/notes.txt", "/assets/link-in/tornado-data.js",
    "/INDEX.HTML", "/assets/APP.JS", "/index.html.", "/assets/app.js.", "/assets/app.js%20", `/assets/${"a".repeat(5000)}`,
  ],
};

for (const [status, targets] of Object.entries(HOSTILE)) {
  for (const target of targets) {
    test(`answers ${status} to ${JSON.stringify(target.slice(0, 60))}`, async () => {
      const reply = await request(target);
      assert.equal(reply.status, Number(status));
      // A fixed text: no private content, folder listing, local path or stack trace.
      // Node's own parser refuses "index.html" before our code runs, with an empty body.
      assert.equal(reply.body, target === "index.html" ? "" : "Not available\n");
      assert.ok(!reply.head.includes("x-injected"));
    });
  }
}

test("allows only GET and HEAD", async () => {
  for (const method of ["POST", "PUT", "DELETE", "PATCH", "OPTIONS", "TRACE"]) {
    const reply = await request("/", { method });
    assert.equal(reply.status, 405, method);
    assert.ok(reply.head.includes("\r\nallow: get, head"), method);
  }
});

test("answers only to its own name and port", async () => {
  assert.equal((await request("/", { host: `localhost:${port}` })).status, 200);
  assert.equal((await request("/", { host: `LOCALHOST:${port}` })).status, 200);
  const others = [
    "evil.example", `evil.example:${port}`, "localhost", "127.0.0.1", "localhost:1", `localhost.evil.example:${port}`,
    `127.0.0.1.evil.example:${port}`, `x@localhost:${port}`, `[::1]:${port}`, `0.0.0.0:${port}`, "",
  ];
  for (const host of others) assert.equal((await request("/", { host })).status, 421, host);

  const twice = await sendRaw(`GET / HTTP/1.1\r\nHost: localhost:${port}\r\nHost: evil.example\r\nConnection: close\r\n\r\n`);
  assert.ok(twice.status >= 400 && twice.status < 500, String(twice.status));
  const none = await sendRaw("GET / HTTP/1.0\r\n\r\n");
  assert.ok(none.status >= 400 && none.status < 500, String(none.status));
});

test("cannot be reached through another network address", async (t) => {
  const address = Object.values(networkInterfaces()).flat().find((entry) => entry.family === "IPv4" && !entry.internal)?.address;
  if (!address) return t.skip("this computer has no other IPv4 address");
  const reached = await new Promise((resolve) => {
    const socket = connect({ port, host: address, timeout: 2_000 });
    const finish = (result) => { socket.destroy(); resolve(result); };
    socket.on("connect", () => finish(true));
    socket.on("error", () => finish(false));
    socket.on("timeout", () => finish(false));
  });
  assert.equal(reached, false);
});

test("survives clients that hang up in the middle of an answer", async () => {
  const hangUp = () => new Promise((resolve, reject) => {
    const socket = connect(port, "127.0.0.1", () => {
      socket.write(`GET /assets/large.bin HTTP/1.1\r\nHost: localhost:${port}\r\n\r\n`);
    });
    socket.once("data", () => socket.resetAndDestroy());
    socket.once("error", reject);
    socket.once("close", resolve);
  });
  await Promise.all(Array.from({ length: 5 }, hangUp));
  assert.equal((await request("/")).status, 200);
  assert.equal(server.exitCode, null);
});

test("prints nothing that a client sent", async () => {
  await request("/%1b]0;owned%07", { host: "forged-host" });
  await request("/assets/forged-path");
  assert.equal(server.output.trim().split("\n").length, 1);
  assert.doesNotMatch(server.output, /forged|owned/);
});

test("says so when the port is taken", async () => {
  const second = startServer("--port", String(port));
  const code = await new Promise((resolve) => { second.once("close", resolve); });
  assert.equal(code, 1);
  assert.match(second.output, new RegExp(`^Port ${port} is already in use\\. Choose another one: npm start -- --port \\d+\\s*$`));
});

test("rejects a port that makes no sense", async () => {
  for (const bad of ["80", "70000", "1e4", "abc", ""]) {
    const child = startServer(`--port=${bad}`);
    const code = await new Promise((resolve) => { child.once("close", resolve); });
    assert.notEqual(code, 0, bad);
    assert.match(child.output, /--port must be/, bad);
  }
});
