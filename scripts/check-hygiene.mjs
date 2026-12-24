// Repository hygiene gate, run by the pre-commit hook and by CI.
//
// Reads every file in the git index (tracked and staged), because the index is
// what gets committed, and hands each one to the rules in scripts/hygiene/.
//
// This file always runs the check when it is loaded. It has no "only when started
// directly" test, because getting that wrong would let the gate pass unchecked.

import { spawnSync } from "node:child_process";
import { checkFile } from "./hygiene/check-file.mjs";

const MAX_GIT_OUTPUT = 512 * 1024 * 1024;
const SUBMODULE = "160000";

function runGit(args, input) {
  const result = spawnSync("git", args, { input, maxBuffer: MAX_GIT_OUTPUT });
  if (result.error) throw new Error(`could not run git ${args[0]}: ${result.error.message}`);
  if (result.status !== 0) {
    throw new Error(`git ${args[0]} failed (${result.status}): ${result.stderr.toString("utf8").trim()}`);
  }
  return result.stdout;
}

const splitNul = (buffer) => buffer.toString("utf8").split("\0").filter(Boolean);

/** Splits git's "details<TAB>path" lines, which both listings below use. */
function splitAtTab(entry) {
  const tab = entry.indexOf("\t");
  return [entry.slice(0, tab), entry.slice(tab + 1)];
}

function listIndex() {
  return splitNul(runGit(["ls-files", "-s", "-z"])).map((entry) => {
    const [details, path] = splitAtTab(entry);
    const [mode, oid] = details.split(" ");
    return { mode, oid, path };
  });
}

/** Contents of the given blobs, keyed by object id. */
function readBlobs(oids) {
  const blobs = new Map();
  if (oids.length === 0) return blobs;
  const output = runGit(["cat-file", "--batch"], `${oids.join("\n")}\n`);
  let offset = 0;
  for (const oid of oids) {
    const headerEnd = output.indexOf("\n", offset);
    const [, type, size] = output.toString("utf8", offset, headerEnd).split(" ");
    if (type !== "blob") throw new Error(`object ${oid} is not a readable blob`);
    const start = headerEnd + 1;
    const end = start + Number(size);
    blobs.set(oid, output.subarray(start, end));
    offset = end + 1;
  }
  return blobs;
}

/** Line endings in the working tree, keyed by path, as git detects them. */
function readEndingsOnDisk() {
  return new Map(
    splitNul(runGit(["ls-files", "--eol", "-z"])).map((entry) => {
      const [details, path] = splitAtTab(entry);
      return [path, /\bw\/(\S*)/.exec(details)?.[1]];
    }),
  );
}

/** Tracked files that .gitignore would keep out, so somebody forced them in. */
function listForceAdded() {
  return new Set(splitNul(runGit(["ls-files", "-c", "-i", "-z", "--exclude-per-directory=.gitignore"])));
}

function checkIndex() {
  const entries = listIndex();
  const blobs = readBlobs([...new Set(entries.filter((e) => e.mode !== SUBMODULE).map((e) => e.oid))]);
  const endings = readEndingsOnDisk();
  const forceAdded = listForceAdded();

  const findings = entries.flatMap(({ mode, oid, path }) => {
    // A submodule has no content of its own here; its mode alone is a finding.
    const file = { path, mode, bytes: blobs.get(oid) ?? Buffer.alloc(0), endingOnDisk: endings.get(path) };
    const found = checkFile(file);
    if (forceAdded.has(path)) found.push({ rule: "ignored-file-tracked" });
    return found.map((finding) => ({ path, ...finding }));
  });
  return { fileCount: entries.length, findings };
}

/** File names are untrusted: keep control characters out of terminals and CI logs. */
const printable = (value) => value.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, "?");

process.chdir(runGit(["rev-parse", "--show-toplevel"]).toString("utf8").replace(/\r?\n$/, ""));
const { fileCount, findings } = checkIndex();
if (fileCount === 0) throw new Error("no file is tracked or staged, so nothing was checked");

if (findings.length > 0) {
  for (const { path, line, rule } of findings) {
    console.error(`${printable(path)}${line ? `:${line}` : ""}  ${rule}`);
  }
  console.error(`\nHygiene check failed: ${findings.length} finding(s) in ${fileCount} file(s).`);
  console.error("The matched text is not shown. If it is a real secret, revoke it; deleting the line is not enough.");
  process.exitCode = 1;
} else {
  console.log(`Hygiene check passed: ${fileCount} file(s).`);
}
