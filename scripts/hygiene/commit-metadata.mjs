// What a commit itself publishes: the author and committer, and the message.

import { checkContent, isGitHubNoreply } from "./sensitive-content.mjs";

// Service addresses in the lines that Claude (Co-Authored-By) and Dependabot
// (Signed-off-by) add to commit messages.
const TOOL_ADDRESS = /^(?:noreply@anthropic\.com|support@github\.com)$/i;

const isAllowedInMessage = (email) => isGitHubNoreply(email) || TOOL_ADDRESS.test(email);

/**
 * @param {{name: string, email: string}[]} people the author and the committer
 * @param {string} message
 * @returns {{rule: string}[]}
 */
export function checkCommit(people, message) {
  const rules = [
    ...people.filter(({ email }) => !isGitHubNoreply(email)).map(() => "identity-not-noreply"),
    ...people.flatMap(({ name }) => checkContent(name)).map(({ rule }) => rule),
    ...checkContent(message, isAllowedInMessage).map(({ rule }) => rule),
  ];
  return [...new Set(rules)].map((rule) => ({ rule }));
}
