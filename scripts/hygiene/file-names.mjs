// Which file and folder names may never be in the repository.
//
// .gitignore keeps these out by default; this list rejects them even when they
// are force-added. tests/repo/sensitive-names.test.mjs runs the same sample names
// through both, so the two cannot drift apart unnoticed.
//
// Each pattern is matched against one lower-cased path segment.

const FORBIDDEN_SEGMENTS = [
  // Environment files, also when renamed: .env-prod, prod.env.txt
  /^\.env/, /\.env(?:\..+)?$/, /^env\.txt$/, /^\.dev\.vars$/, /\.tfvars(?:\.json)?$/, /\.tfstate(?:\..*)?$/,
  // Keys, certificates, keystores
  /\.(?:pem|key|ppk|p7b|p7c|p8|p12|pfx|pkcs12|cer|crt|csr|der|jks|keystore|kdbx|asc|gpg|ovpn|publishsettings)$/,
  /^id_(?:rsa|dsa|ecdsa|ed25519)/, /^\.(?:ssh|gnupg)$/, /(?:private|deploy)[-_]?key/,
  // Credentials, tokens, passwords, also with a prefix: my-secrets.txt
  /^\.(?:npmrc|pnpmrc|yarnrc|yarnrc\.yml|netrc|pypirc|pgpass|htpasswd|git-credentials|vault-token|s3cfg|boto|config)$/,
  /^_netrc$/, /^\.vault_pass/, /^credentials-/, /^client_secret/, /^service[-_]account.*\.json$/,
  /(?:passwords?|secrets?|credentials|api[-_]?keys?)(?:\..+)?$/,
  // Style sheets and scripts called "tokens" hold design tokens, not secrets
  /tokens?(?:\.(?!(?:css|m?js)$).+)?$/,
  // Any of these words anywhere: secrets-prod.yml. Code may be about them: secret-scan.test.mjs
  /(?:password|secret|credential|api[-_]?key|token)(?!.*\.(?:css|m?js)$)/,
  /^auth\.json$/, /^cookies\.(?:txt|json)$/, /^hosts\.ya?ml$/, /^keys?\../, /^local\.settings\.json$/,
  // Cloud and deployment CLI folders
  /^\.(?:aws|azure|gcloud|gcp|kube|docker|terraform|vercel|netlify|wrangler|firebase)$/, /^kubeconfig/,
  // AI assistant files, chats, transcripts
  /^\.claude/, /^(?:claude|agents|gemini)\.md$/, /\.local(?:\..+)?$/, /^\.?mcp\.json$/,
  /^\.(?:cursor|cursorrules|cursorignore|codex|gemini|windsurf|windsurfrules|continue|cline|clinerules|roo|copilot)$/,
  /^\.(?:specstory|playwright-mcp)$/, /^\.aider/, /^copilot-instructions\.md$/,
  /(?:^|[-_.])chats?(?:\..+)?$/, /^chat[-_]?(?:export|log|history)/, /^conversations?(?:[-_.].*)?$/,
  /^session\.(?:md|txt|json)$/, /^sessions$/, /^prompts?\../, /^prompts$/, /^memory\.md$/,
  /^transcripts?(?:[.-].*)?$/, /\.transcript(?:\..*)?$/, /\.jsonl$/,
  // Logs, dumps, archives, databases
  /\.(?:log|har|dmp|dump|zip|7z|rar|tar|tgz|gz|bz2|xz|db|sqlite3?|mdb|accdb|bacpac)$/,
];

/** Checks every segment, so a forbidden folder condemns whatever is inside it. */
export function checkName(path) {
  const segments = path.toLowerCase().split("/");
  const forbidden = segments.some((segment) => FORBIDDEN_SEGMENTS.some((pattern) => pattern.test(segment)));
  return forbidden ? [{ rule: "forbidden-name" }] : [];
}
