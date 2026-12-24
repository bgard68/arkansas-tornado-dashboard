// The same sample names go through .gitignore and through the hygiene rule, so a
// class that is missing from either one fails here.

import assert from "node:assert/strict";
import { test } from "node:test";
import { checkName } from "../../scripts/hygiene/file-names.mjs";
import { GitSandbox } from "./helpers/git-sandbox.mjs";

const SENSITIVE = [
  ".env", ".env.local", ".env.production", "config/prod.env", ".envrc", ".dev.vars", "infra/main.tfvars", "terraform.tfstate",
  "server.pem", "certs/site.key", "login.ppk", "cert.pfx", "cert.p12", "app.keystore", "app.jks", "vault.kdbx",
  "id_rsa", "id_ed25519", "id_ed25519.pub", ".ssh/config", ".gnupg/pubring.kbx",
  ".npmrc", ".netrc", "_netrc", ".pypirc", ".pgpass", ".git-credentials", ".htpasswd",
  "credentials", "credentials.json", "client_secret_1.json", "service-account.json", "service_account-prod.json",
  "secret.txt", "secrets.yml", "secrets/a.txt", "token.txt", "tokens.json", "github.token", "passwords.txt",
  "apikey.txt", "api_keys.json", "api-key.txt",
  ".aws/credentials", ".azure/accessTokens.json", ".gcloud/x", ".kube/config", "kubeconfig", ".docker/config.json", ".terraform/x",
  ".claude/settings.local.json", ".claude.json", "CLAUDE.md", "docs/CLAUDE.md", "CLAUDE.local.md", "AGENTS.md", "GEMINI.md",
  ".mcp.json", ".cursor/rules", ".cursorrules", ".aider.chat.history.md", ".codex/x", ".windsurf/x",
  ".github/copilot-instructions.md", "chats/today.md", "chat-export.json", "chat_history.txt",
  "conversation.md", "conversations.json", "transcript.md", "transcripts/a.txt", "session.jsonl",
  ".env-prod", ".env_prod", "env.txt", "prod.env.txt", ".environment",
  "token", "access_token", "github_token.txt", "gh-token.txt", "tokens.yml", "password", "mypasswords.txt", "my-secrets.txt",
  "auth.json", "cookies.txt", ".config/gh/hosts.yml", ".pnpmrc", ".s3cfg", ".boto",
  "private-key.txt", "deploy_key", "cert.p7b", "vpn.ovpn",
  "chat.md", "chat.txt", "claude-chat.md", "settings.local.json", ".claude-backup/x", ".specstory/x", ".playwright-mcp/x",
  "secrets-prod.yml", "tokens-backup.txt", "password-list.txt", "api-key-prod.txt", "credential-dump.csv", "secrets-old/a.txt",
  "conversation-1.md", "conversations_old.txt", "chatlog.txt", "chat_log.txt", "session.md", "sessions/a.txt",
  "prompts/a.md", "prompt.txt", "MEMORY.md", "hosts.yml", "key.txt", "keys.json", "local.settings.json",
  "debug.log", "session.har", "crash.dmp", "backup.zip", "raw.csv.gz", "data.tgz", "local.db", "local.sqlite",
];

const NEEDED = [
  ".editorconfig", ".gitattributes", ".githooks/pre-commit", ".github/dependabot.yml", ".github/workflows/ci.yml",
  ".github/codeql/codeql-config.yml", ".gitignore", "LICENSE", "README.md", "SECURITY.md", "docs/DATA.md",
  "index.html", "package.json", "package-lock.json", "eslint.config.js",
  "assets/js/core.js", "assets/js/tokens.js", "assets/css/styles.css", "assets/css/tokens.css", "data/tornado-data.js",
  ".githooks/commit-msg", ".github/actions/install-gitleaks/action.yml", "docs/screenshot.png",
  "scripts/build-data.mjs", "scripts/serve.mjs", "scripts/hygiene/sensitive-content.mjs", "tests/repo/secret-scan.test.mjs",
  "tests/data/fixtures/sample.csv", "tests/repo/sensitive-names.test.mjs",
  "vendor/leaflet/leaflet-src.js", "vendor/leaflet/LICENSE", "vendor/leaflet/images/layers.png",
];

/** The subset of paths that the project's .gitignore, and nothing else, ignores. */
function ignoredByProject(t, paths) {
  const sandbox = new GitSandbox(t);
  sandbox.copyFromRepo(".gitignore");
  for (const path of paths) if (path !== ".gitignore") sandbox.write(path, "x\n");
  const listed = sandbox.git("ls-files", "--others", "--ignored", "--exclude-per-directory=.gitignore", "-z");
  return new Set(listed.split("\0").filter(Boolean));
}

test(".gitignore keeps every sensitive sample out", (t) => {
  // ".aws/credentials" and "credentials" and so on are written for real, because
  // git decides differently for a file inside an ignored folder.
  const ignored = ignoredByProject(t, SENSITIVE);
  assert.deepEqual(SENSITIVE.filter((path) => !ignored.has(path)), []);
});

test("the hygiene rule rejects every sensitive sample, even when force-added", () => {
  assert.deepEqual(SENSITIVE.filter((path) => checkName(path).length === 0), []);
});

test("the hygiene rule ignores letter case", () => {
  assert.deepEqual(checkName("Docs/.ENV.Local"), [{ rule: "forbidden-name" }]);
});

test("neither one hides a file the project needs", (t) => {
  assert.deepEqual([...ignoredByProject(t, NEEDED)], []);
  assert.deepEqual(NEEDED.filter((path) => checkName(path).length > 0), []);
});
