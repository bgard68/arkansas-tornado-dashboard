// Tornadoes listed twice: exact repeats are dropped, likely split records are only reported.
import { MATCH } from './config.mjs';

/** Keeps the first of any records with the same time and path. */
export function dropDuplicates(tornadoes, report) {
  const seen = new Map();
  return tornadoes.filter((tornado) => {
    const key = JSON.stringify([tornado.date, tornado.time, tornado.path]);
    const first = seen.get(key);
    if (!first) {
      seen.set(key, tornado);
      return true;
    }
    report.add('deduplicated', { source: tornado.source, id: tornado.sourceId, reason: `same time and path as ${first.id}` });
    return false;
  });
}

const touches = (end, start) => end.every((value, axis) => Math.abs(value - start[axis]) <= MATCH.segmentJoinDeg);

/**
 * Reports records that start exactly where an earlier one on the same day ends. The source
 * counts them as separate tornadoes, and so does the dashboard, but they may be one.
 */
export function reportTouching(tornadoes, report) {
  const lines = tornadoes.filter((tornado) => tornado.path.length > 1);
  for (const day of Map.groupBy(lines, (tornado) => tornado.date).values()) {
    for (const first of day) {
      for (const next of day) {
        if (next === first || next.epoch < first.epoch || !touches(first.path.at(-1), next.path[0])) continue;
        report.add('may-be-one-tornado', {
          source: next.source, id: next.sourceId, reason: `starts where ${first.sourceId} ends; both kept`,
          minutesApart: (next.epoch - first.epoch) / 60_000,
        });
      }
    }
  }
}
