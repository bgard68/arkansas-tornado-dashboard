// Serves the site on this computer only, for trying it out.
// Usage: node scripts/serve.mjs [--port 8080]
//
// Requests are not logged, so nothing a client sends can reach the terminal.

import { readFile, readdir, realpath, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { SITE_PATHS, isDocument } from "./site/published-files.mjs";
import { parseRequestPath } from "./site/request-path.mjs";

const ADDRESS = "127.0.0.1";
const CONTENT_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  "": "text/plain; charset=utf-8", // LICENSE
};

function readPort() {
  const { values } = parseArgs({ options: { port: { type: "string", default: "8080" } } });
  const port = Number(values.port);
  // 0 lets the system choose a free port, which the tests use.
  if (!/^\d{1,5}$/.test(values.port) || (port !== 0 && port < 1024) || port > 65535) {
    throw new Error("--port must be 0 or a number from 1024 to 65535");
  }
  return port;
}

/** Runs a file operation; null when the file is not there, which is a 404 and not a fault. */
async function unlessMissing(operation) {
  try {
    return await operation();
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

/**
 * The files under one site path. A link is neither a file nor a folder here, so it is
 * skipped. readdir's own `recursive` option follows junctions on Windows, without end
 * when one points back to a folder above it.
 */
async function listFiles(start) {
  if ((await stat(start)).isFile()) return [start];
  const entries = await readdir(start, { withFileTypes: true });
  const lists = await Promise.all(entries.map((entry) => {
    const path = join(start, entry.name);
    if (entry.isFile()) return [path];
    return entry.isDirectory() ? listFiles(path) : [];
  }));
  return lists.flat();
}

/** Reads a file unless a symbolic link or junction was followed to reach it. */
async function readUnlinkedFile(file) {
  return (await realpath(file)) === file ? readFile(file) : null;
}

/**
 * The content of a site file, or null. The request is only compared with the names of
 * files found on disk and never becomes part of a file path, so no spelling of it can
 * lead anywhere else. Listing on every request keeps the answer current while editing.
 */
async function readSiteFile(root, path) {
  if (isDocument(path)) return null;
  for (const sitePath of SITE_PATHS) {
    const files = (await unlessMissing(() => listFiles(join(root, sitePath)))) ?? [];
    const file = files.find((candidate) => relative(root, candidate).replaceAll(sep, "/") === path);
    if (file) return unlessMissing(() => readUnlinkedFile(file));
  }
  return null;
}

function send(request, response, status, body, headers = {}) {
  response.writeHead(status, {
    "Content-Type": "text/plain; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Cache-Control": "no-store",
    ...headers,
  });
  response.end(request.method === "HEAD" ? undefined : body);
}

/** A page elsewhere can point its own name at 127.0.0.1, but it cannot fake this header. */
function isLocalHost(request) {
  const hosts = request.headersDistinct.host ?? [];
  const { localPort } = request.socket;
  return hosts.length === 1 && [`localhost:${localPort}`, `${ADDRESS}:${localPort}`].includes(hosts[0].toLowerCase());
}

async function answer(root, request, response) {
  if (!isLocalHost(request)) return send(request, response, 421, "Unknown host\n");
  if (request.method !== "GET" && request.method !== "HEAD") {
    return send(request, response, 405, "Method not allowed\n", { Allow: "GET, HEAD" });
  }
  const path = parseRequestPath(request.url);
  if (path === null) return send(request, response, 400, "Not available\n");
  const content = await readSiteFile(root, path);
  if (content === null) return send(request, response, 404, "Not available\n");
  const type = CONTENT_TYPES[extname(path).toLowerCase()] ?? "application/octet-stream";
  return send(request, response, 200, content, { "Content-Type": type });
}

const root = await realpath(join(fileURLToPath(import.meta.url), "..", ".."));
const port = readPort();

const server = createServer((request, response) => {
  answer(root, request, response).catch((error) => {
    // Only the code: the message would show a path from this computer.
    console.error(`Could not read a site file (${error.code ?? error.name})`);
    if (response.headersSent) response.destroy();
    else send(request, response, 500, "Server error\n");
  });
});

server.on("error", (error) => {
  if (error.code !== "EADDRINUSE") throw error;
  console.error(`Port ${port} is already in use. Choose another one: npm start -- --port ${port === 65535 ? 8080 : port + 1}`);
  process.exitCode = 1;
});

server.listen(port, ADDRESS, () => {
  console.log(`Serving the dashboard at http://${ADDRESS}:${server.address().port}/  (Ctrl+C stops it)`);
});
