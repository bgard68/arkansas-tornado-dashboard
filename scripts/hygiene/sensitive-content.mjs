// Text that must never be published: secrets, personal email addresses and paths
// from somebody's machine. Findings carry a rule and a line, never the match.
//
// gitleaks knows many more kinds of secret, but its default rules silently skip some
// files by name, among them .svg, .png, .pdf, go.sum, jquery.js and bootstrap.js. In
// those, only the patterns below are looked for.

import { lineAt } from "./text-format.mjs";

const MAX_LINES_PER_RULE = 20;

const SECRETS = [
  /-----BEGIN [A-Z0-9 ]{0,40}PRIVATE KEY(?: BLOCK)?-----/g,
  /\bPuTTY-User-Key-File-\d/g,
  /\bgh[pousr]_[A-Za-z0-9]{36,}/g,
  /\bgithub_pat_[A-Za-z0-9_]{50,}/g,
  /\bglpat-[A-Za-z0-9_-]{20,}/g,
  /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g,
  /\bAIza[A-Za-z0-9_-]{35}/g,
  /\bxox[abeoprs]-[A-Za-z0-9-]{10,}/g,
  /\bsk-(?:ant|proj|svcacct)-[A-Za-z0-9_-]{20,}/g,
  /\bsk-[A-Za-z0-9]{32,}/g,
  /\b[rs]k_live_[A-Za-z0-9]{16,}/g,
  /\bnpm_[A-Za-z0-9]{36}/g,
  /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\./g,
  /\bAccountKey=[A-Za-z0-9+/]{40,}/g,
  // Authorization headers
  /\bBearer\s{1,4}(?=[A-Za-z._~+/-]{0,200}\d)[A-Za-z0-9._~+/-]{16,}/gi,
  /\bAuthorization["']?\s{0,4}[:=]\s{0,4}["']?Basic\s{1,4}[A-Za-z0-9+/=]{8,}/gi,
  // A URL with a user name and password in it
  /\b[a-z][a-z0-9+.-]{1,20}:\/\/[^\s/:@"'`]{1,64}:[^\s/@"'`]{3,128}@/gi,
  // password = "..." and similar assignments
  /(?<![a-z])(?:password|passwd|pwd|secret|token|api[-_]?key|access[-_]?key)["']?\s{0,4}[:=]\s{0,4}["'][^"'\s]{8,200}["']/gi,
  // The same without quotes, as in .env, YAML and connection strings. The value must
  // mix letters and digits and stand alone, so code like `token = readToken()` passes.
  /(?:password|passwd|pwd|secret|token|api[-_]?key|access[-_]?key)["']?\s{0,4}[:=]\s{0,4}(?=[^\s"'`;,(){}[\]<>$]{0,200}\d)(?=[^\s"'`;,(){}[\]<>$]{0,200}[a-z])[^\s"'`;,(){}[\]<>$]{8,200}(?=[\s"'`;,)}\]<>]|$)/gi,
];

// "icon@2x.png" is an image for sharp screens, not an address. It is let through only
// when the name ends right there; with more of a domain behind it, it is an address.
const EMAILS = [/[A-Za-z0-9._%+[\]-]{1,64}@(?!2x\.png(?![\w%-]|\.\w))(?:[A-Za-z0-9-]{1,63}\.){1,8}[A-Za-z]{2,24}\b/g];
const NOREPLY_EMAIL = /(?:@users\.noreply\.github\.com|^noreply@github\.com)$/i;

export const isGitHubNoreply = (email) => NOREPLY_EMAIL.test(email);

const LOCAL_PATHS = [
  /\b[A-Z]:[\\/]{1,4}Users[\\/]{1,4}[^\s\\/"'`]/gi,
  /(?<![\w.~-])(?:\/(?:mnt|cygdrive|host_mnt))?\/[a-z]\/Users\/[^\s/"'`]/gi,
  /(?<![\w.~-])\/(?:home|Users)\/[A-Za-z0-9._-]/g,
  /\bAppData[\\/]{1,4}(?:Local|LocalLow|Roaming)\b/gi,
  // How Claude Code names a project's folder: the path with its separators as dashes
  /\b[A-Z]--Users-[^\s\\/"'`]/gi,
  /(?<![\w-])-(?:home|Users)-[A-Za-z0-9]/g,
];

const ESCAPED = { "%2f": "/", "%3a": ":", "%40": "@", "%5c": "\\" };

/** Undoes the URL escapes that can hide an address or a path. Line numbers stay the same. */
const unescapeUrls = (text) => text.replace(/%(?:2f|3a|40|5c)/gi, (escape) => ESCAPED[escape.toLowerCase()]);

function findLines(rule, text, patterns, isAllowed = () => false) {
  const lines = new Set();
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      if (lines.size >= MAX_LINES_PER_RULE) break;
      if (!isAllowed(match[0])) lines.add(lineAt(text, match.index));
    }
  }
  return [...lines].sort((a, b) => a - b).map((line) => ({ rule, line }));
}

/** `isAllowedEmail` decides which addresses may appear; by default GitHub's noreply ones. */
export function checkContent(text, isAllowedEmail = isGitHubNoreply) {
  const readable = unescapeUrls(text);
  return [
    ...findLines("secret-content", text, SECRETS),
    ...findLines("email-address", readable, EMAILS, isAllowedEmail),
    ...findLines("local-path", readable, LOCAL_PATHS),
  ];
}
