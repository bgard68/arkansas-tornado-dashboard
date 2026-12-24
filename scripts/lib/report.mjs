// The build report: every record that was rejected, joined, matched, excluded or in conflict.

export function createReport() {
  const entries = [];
  return {
    /** @param {string} kind  @param {{source: string, id: string, reason: string}} entry */
    add(kind, entry) {
      entries.push({ kind, ...entry });
    },
    entries,
  };
}

/** Text safe to print: source values cannot start a new line or send a terminal command. */
export const printable = (text) => String(text).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '?');

const HEADING_FIELDS = new Set(['kind', 'source', 'id', 'reason']);

function describe(entry) {
  const details = Object.entries(entry)
    .filter(([key]) => !HEADING_FIELDS.has(key))
    .map(([key, value]) => `${key}=${typeof value === 'string' ? value : JSON.stringify(value)}`);
  return [`- [${entry.source} ${entry.id}]`, entry.reason, ...details].join(' ');
}

export function formatReport(entries) {
  return [...Map.groupBy(entries, (entry) => entry.kind)]
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([kind, matching]) => ['', `## ${kind} (${matching.length})`, ...matching.map(describe)])
    .map(printable)
    .join('\n');
}

export const formatProblems = (problems) => problems.map((problem) => `- ${printable(problem)}`).join('\n');
