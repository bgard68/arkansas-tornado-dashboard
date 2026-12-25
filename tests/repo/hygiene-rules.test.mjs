// The rules on their own: no repository, no files. Hostile values are assembled
// from pieces so that no scanner, ours included, flags this source file.

import assert from "node:assert/strict";
import { test } from "node:test";
import { checkFile } from "../../scripts/hygiene/check-file.mjs";

const join = (...parts) => parts.join("");
const rulesFor = (path, content, extra = {}) =>
  checkFile({ path, mode: "100644", bytes: Buffer.from(content), endingOnDisk: "lf", ...extra }).map(({ rule }) => rule);

const SECRETS = {
  "private key header": join("-----BEGIN ", "RSA PRIVATE", " KEY-----"),
  "OpenSSH key header": join("-----BEGIN ", "OPENSSH PRIVATE", " KEY-----"),
  "PuTTY key": join("PuTTY-User-", "Key-File-3: ssh-ed25519"),
  "GitHub token": join("gh", "p_", "a1B2".repeat(9)),
  "GitHub fine-grained token": join("github_", "pat_", "a1B2".repeat(15)),
  "AWS key id": join("AK", "IA", "ABCD".repeat(4)),
  "Google API key": join("AI", "za", "a1B2c".repeat(7)),
  "Slack token": join("xo", "xb-", "1234567890-abcdef"),
  "Anthropic key": join("sk-", "ant-", "a1B2".repeat(8)),
  "npm token": join("np", "m_", "a1B2".repeat(9)),
  "JSON web token": join("ey", "J", "a1B2c3".repeat(3), ".ey", "J", "a1B2c3".repeat(3), ".sig"),
  "storage account key": join("Account", "Key=", "a1B2".repeat(12)),
  // The host has no dot, because a password followed by a dotted host also reads as an email address.
  "URL with a password": join("postgres", "://", "admin:", "hunter2hunter2", "@localhost/app"),
  "password assignment": join("pass", 'word = "', "correct-horse", '"'),
  "quoted JSON secret": join('"api', '_key": "', "a1B2c3d4e5", '"'),
  "password in an .env line": join("DB_PASS", "WORD=", "summer", "time99"),
  "password in YAML": join("pass", "word: ", "summer", "time99"),
  "password in a connection string": join("Server=db;Pass", "word=", "summer", "time99;"),
  "bearer header": join("Authorization: Bea", "rer ", "a1B2c3".repeat(5)),
  "basic header": join("Authorization: Ba", "sic ", "YWRtaW46aHVudGVy"),
};

test("does not mistake ordinary code and prose for a secret", () => {
  const ordinary = [
    "password: null", "password = readPassword2()", "const token = readToken();", "token = tokens[index1234]",
    "token: process.env.TOKEN,", "secret: true", "id-token: write", "password=${DB_PASSWORD1}", "Password: at least 12 characters",
    "Bearer of bad news", "a bearer authentication-scheme", "--token-width: 12345678px;",
  ];
  for (const line of ordinary) assert.deepEqual(rulesFor("a.txt", `${line}\n`), [], line);
});

for (const [name, secret] of Object.entries(SECRETS)) {
  test(`finds a ${name} and says where, not what`, () => {
    const findings = checkFile({ path: "a.txt", mode: "100644", bytes: Buffer.from(`one\ntwo ${secret}\n`), endingOnDisk: "lf" });
    assert.deepEqual(findings, [{ rule: "secret-content", line: 2 }]);
  });
}

test("finds an email address, but allows GitHub noreply addresses", () => {
  assert.deepEqual(rulesFor("a.md", join("mail someone", "@", "example.com\n")), ["email-address"]);
  assert.deepEqual(rulesFor("a.md", join("x noreply@github.com.", "evil.example\n")), ["email-address"]);
  assert.deepEqual(rulesFor("a.md", join("https://example.org/?to=someone", "%40", "example.com\n")), ["email-address"]);
  assert.deepEqual(rulesFor("a.md", join("noreply", "@", "anthropic.com\n")), ["email-address"]);
  assert.deepEqual(rulesFor("a.md", "1+bgard68@users.noreply.github.com and noreply@github.com\n"), []);
});

test("does not mistake a package version or a pinned action for an email address", () => {
  assert.deepEqual(rulesFor("a.yml", "uses: actions/checkout@v7.0.1\n# npm i leaflet@1.9.4\n"), []);
});

test("does not mistake the name of a sharp-screen image for an email address", () => {
  for (const text of ["iconRetinaUrl: 'my-icon@2x.png',", "url(images/layers@2x.png)", "See my-icon@2x.png.", "a@2x.png b@2x.png"]) {
    assert.deepEqual(rulesFor("a.js", `${text}\n`), [], text);
  }
});

test("finds an email address that only resembles such an image name, or stands next to one", () => {
  const hostile = [
    join("someone", "@", "2x.com"),
    join("someone", "@", "2x.png.example.com"),
    join("someone", "@", "2x.png-example.com"),
    join("someone", "@", "2x.pngs"),
    join("someone", "@", "12x.png"),
    join("someone", "@", "mail.2x.png"),
    join("someone", "@", "2x.jpg"),
    join("icon", "@", "2x.png", "@", "example.com"),
    join("icon@2x.png someone", "@", "example.com"),
    join("someone", "@", "example.com icon@2x.png"),
    join("icon@2x.png,someone", "@", "example.com"),
    join("someone", "%40", "2x.png.example.com"),
    join("someone", "%40", "2x.png%2Eexample.com"),
  ];
  for (const text of hostile) assert.deepEqual(rulesFor("a.txt", `${text}\n`), ["email-address"], text);
});

test("finds paths from a local machine", () => {
  const paths = [
    join("C:", "\\Users\\", "someone\\x"),
    join("c:", "/Users/", "someone/x"),
    join('"C:', "\\\\Users\\\\", 'someone"'),
    join("/c/", "Users/", "someone"),
    join("/mnt/c/", "Users/", "someone"),
    join("/ho", "me/", "someone/x"),
    join("/Us", "ers/", "someone/x"),
    join("%USERPROFILE%\\App", "Data\\", "Local\\x"),
    join("/C/", "Users/", "someone"),
    join("/cygdrive/c/", "Users/", "someone"),
    join("C%3A%5C", "Users%5C", "someone"),
    join("%2Fho", "me%2F", "someone"),
    join("C-", "-Users-", "someone-project"),
    join("-ho", "me-", "someone-project"),
  ];
  for (const path of paths) assert.deepEqual(rulesFor("a.txt", `see ${path}\n`), ["local-path"], path);
});

test("does not mistake a web address for a local path", () => {
  assert.deepEqual(rulesFor("a.md", "https://example.org/home/page and https://example.org/Users/list\n"), []);
});

test("checks text format", () => {
  assert.deepEqual(rulesFor("a.js", "x\r\ny\r\n"), ["crlf-in-repository"]);
  assert.deepEqual(rulesFor("a.js", "x\n", { endingOnDisk: "crlf" }), ["wrong-line-endings-on-disk"]);
  assert.deepEqual(rulesFor("a.js", "x\n", { endingOnDisk: "mixed" }), ["wrong-line-endings-on-disk"]);
  assert.deepEqual(rulesFor("a.ps1", "x\n", { endingOnDisk: "crlf" }), []);
  assert.deepEqual(rulesFor("a.ps1", "x\n", { endingOnDisk: "lf" }), ["wrong-line-endings-on-disk"]);
  assert.deepEqual(rulesFor("a.js", Buffer.from([0xef, 0xbb, 0xbf, 0x78, 0x0a])), ["byte-order-mark"]);
  assert.deepEqual(rulesFor("a.js", "no newline"), ["no-final-newline"]);
  assert.deepEqual(rulesFor("a.js", "x\n"), []);
  assert.deepEqual(rulesFor("empty.txt", ""), []);
});

test("rejects bytes that are not UTF-8 text", () => {
  assert.deepEqual(rulesFor("a.txt", Buffer.from("x\n", "utf16le")), ["not-utf8-text"]);
  assert.deepEqual(rulesFor("a.txt", Buffer.from([0x63, 0xe9, 0x0a])), ["not-utf8-text"]);
});

test("vendored files may keep their format but may not hold secrets", () => {
  assert.deepEqual(rulesFor("vendor/lib/a.js", "x\r\ny"), []);
  assert.deepEqual(rulesFor("vendor/lib/a.js", SECRETS["GitHub token"]), ["secret-content"]);
});

test("scans image bytes for text that should not be there", () => {
  const image = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00]), Buffer.from(SECRETS["AWS key id"]), Buffer.from([0x00])]);
  assert.deepEqual(rulesFor("a.png", image), ["secret-content"]);
});

test("rejects every file that would hide something from gitleaks", () => {
  for (const path of [".gitleaks.toml", ".gitleaksignore", "sub/.gitleaksignore", "sub/.gitattributes"]) {
    assert.deepEqual(rulesFor(path, "x\n"), ["hides-from-secret-scan"], path);
  }
  for (const line of ["notes.txt -diff", "* binary", "*.txt binary", "* filter=lfs diff=lfs -text", "[attr]quiet -diff", "docs/*.png -diff"]) {
    const attributes = Buffer.from(`* text=auto\n${line}\n`);
    const findings = checkFile({ path: ".gitattributes", mode: "100644", bytes: attributes, endingOnDisk: "lf" });
    assert.deepEqual(findings, [{ rule: "hides-from-secret-scan", line: 2 }], line);
  }
  assert.deepEqual(rulesFor(".gitattributes", "# a -diff comment\n* text=auto eol=lf\n*.png binary\nvendor/** -text\n"), []);
});

test("limits file size, with room only for the generated data file", () => {
  const twoMegabytes = "x".repeat(2 * 1024 * 1024 - 1) + "\n";
  assert.deepEqual(rulesFor("notes.txt", twoMegabytes), ["file-too-large"]);
  assert.deepEqual(rulesFor("data/tornado-data.js", twoMegabytes), []);
  assert.deepEqual(rulesFor("data/tornado-data.js", twoMegabytes.repeat(3)), ["file-too-large"]);
  assert.deepEqual(rulesFor("assets/data/tornado-data-ok.js", twoMegabytes), []);
  assert.deepEqual(rulesFor("assets/data/tornado-data-ok.js", twoMegabytes.repeat(3)), ["file-too-large"]);
  assert.deepEqual(rulesFor("assets/data/tornado-data-tx.js", twoMegabytes.repeat(3)), []);
  assert.deepEqual(rulesFor("assets/data/tornado-data-tx.js", twoMegabytes.repeat(5)), ["file-too-large"]);
  assert.deepEqual(rulesFor("assets/data/tornado-data-zz.js", twoMegabytes), ["file-too-large"]);
});

test("rejects links, submodules and hooks that would not run", () => {
  assert.deepEqual(rulesFor("link", "target\n", { mode: "120000" }), ["symlink-or-submodule"]);
  assert.deepEqual(rulesFor("module", "", { mode: "160000" }), ["symlink-or-submodule"]);
  assert.deepEqual(rulesFor(".githooks/pre-commit", "#!/bin/sh\n"), ["hook-not-executable"]);
  assert.deepEqual(rulesFor(".githooks/pre-commit", "#!/bin/sh\n", { mode: "100755" }), []);
});

test("copes with a long hostile line in reasonable time", () => {
  const started = performance.now();
  rulesFor("a.txt", `${"a.".repeat(200_000)}${"@".repeat(50_000)}\n`);
  assert.ok(performance.now() - started < 5_000);
});
