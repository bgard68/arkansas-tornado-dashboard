// Checks what commits publish besides files: names, email addresses and messages.
//
//   node scripts/check-commits.mjs                   every commit and annotated tag
//   node scripts/check-commits.mjs --message <file>  the commit being made (commit-msg hook)
//
// Prints the commit and the rule, never the name, address or text.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { checkCommit } from "./hygiene/commit-metadata.mjs";

const MAX_GIT_OUTPUT = 512 * 1024 * 1024;
const FIELDS = ["%H", "%an", "%ae", "%cn", "%ce", "%B"];

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: MAX_GIT_OUTPUT });

/** Reads "Name <address> time zone", the form `git var` prints. */
function parseIdentity(text) {
  const match = /^(.*?) ?<([^>]*)> \d+ [+-]\d{4}\s*$/.exec(text);
  if (!match) throw new Error("git printed an identity in an unexpected form");
  return { name: match[1], email: match[2] };
}

function pendingCommit(messageFile) {
  const people = ["GIT_AUTHOR_IDENT", "GIT_COMMITTER_IDENT"].map((name) => parseIdentity(git("var", name)));
  return [{ label: "this commit", people, message: readFileSync(messageFile, "utf8") }];
}

function wholeHistory() {
  // A shallow clone would pass without having seen the commits it leaves out.
  if (git("rev-parse", "--is-shallow-repository").trim() !== "false") {
    throw new Error("this clone is shallow, so its history cannot be checked; run git fetch --unshallow");
  }
  const values = git("log", "--all", "-z", `--format=${FIELDS.join("%x00")}`).split("\0");
  const commits = [];
  for (let i = 0; i + FIELDS.length <= values.length; i += FIELDS.length) {
    const [id, authorName, authorEmail, committerName, committerEmail, message] = values.slice(i, i + FIELDS.length);
    const people = [{ name: authorName, email: authorEmail }, { name: committerName, email: committerEmail }];
    commits.push({ label: id.slice(0, 12), people, message });
  }
  if (commits.length !== Number(git("rev-list", "--all", "--count"))) throw new Error("could not read every commit");
  return commits;
}

/** Annotated tags carry a name, an address and a message of their own. */
function annotatedTags() {
  const ids = git("for-each-ref", "--format=%(objecttype) %(objectname)", "refs/tags")
    .split("\n").filter((line) => line.startsWith("tag ")).map((line) => line.slice(4));
  return ids.map((id) => {
    const text = git("cat-file", "tag", id);
    const headerEnd = text.indexOf("\n\n");
    const tagger = /^tagger (.*)$/m.exec(text.slice(0, headerEnd));
    if (!tagger) throw new Error(`tag ${id.slice(0, 12)} has no tagger, so it cannot be checked`);
    return { label: `tag ${id.slice(0, 12)}`, people: [parseIdentity(tagger[1])], message: text.slice(headerEnd) };
  });
}

const { values: options } = parseArgs({ options: { message: { type: "string" } } });
const commits = options.message === undefined ? wholeHistory() : pendingCommit(options.message);
if (commits.length === 0) throw new Error("there are no commits, so nothing was checked");

const tags = options.message === undefined ? annotatedTags() : [];
const findings = [...commits, ...tags].flatMap(({ label, people, message }) => checkCommit(people, message).map(({ rule }) => `${label}  ${rule}`));
if (findings.length > 0) {
  console.error(findings.join("\n"));
  console.error(`\nCommit check failed: ${findings.length} finding(s) in ${commits.length} commit(s) and ${tags.length} annotated tag(s).`);
  console.error("Use your GitHub noreply address: https://github.com/settings/emails");
  process.exitCode = 1;
} else {
  console.log(`Commit check passed: ${commits.length} commit(s) and ${tags.length} annotated tag(s).`);
}
