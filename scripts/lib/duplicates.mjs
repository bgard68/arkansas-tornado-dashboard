// Tornadoes listed twice. SPC's repeats stay, with a note, because SPC counts each of them and
// accounts show that some are separate tornadoes. Other exact repeats are dropped, and likely
// split records are only reported.
import { MATCH } from './config.mjs';

const placeInTime = ({ date, time, path }) => JSON.stringify([date, time, path]);

/** Marks SPC's records that have the same time and path as another one. */
export function noteRepeats(tornadoes, report) {
  const groups = Map.groupBy(tornadoes, placeInTime);
  return tornadoes.map((tornado) => {
    const group = groups.get(placeInTime(tornado));
    if (group.length === 1) return tornado;
    report.add('repeat-kept', {
      source: tornado.source, id: tornado.sourceId, reason: 'same time and path as another record; kept', records: group.map(({ id }) => id),
    });
    const note = `SPC lists ${group.length} tornadoes with this same time and location. They may be separate tornadoes or one listed more than once.`;
    return { ...tornado, isRepeat: true, notes: [...(tornado.notes ?? []), note] };
  });
}

/** Keeps the first of any records with the same time and path, unless they are marked repeats. */
export function dropDuplicates(tornadoes, report) {
  const seen = new Map();
  return tornadoes.filter((tornado) => {
    if (tornado.isRepeat) return true;
    const key = placeInTime(tornado);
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
