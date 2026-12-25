// Decides which rows of surveyed-tornadoes.mjs become tornadoes, and stops when a row needs a new review.
import { MATCH, SPC_LAST_YEAR } from './config.mjs';
import { distanceMiles, pointToPathMiles, roundPath, samplePath } from './geometry.mjs';
import { epochToCst, minutesBetween } from './time.mjs';

export const SURVEY_NOTE = 'This tornado is from an NWS damage survey. NCEI does not list it yet.';

/** The precision of the ends in a row; surveys give many more decimals. */
const END_DECIMALS = 2;
const SAMPLE_MILES = 0.25;

const milesApart = (path, other) => Math.min(
  ...samplePath(path, SAMPLE_MILES).map((point) => pointToPathMiles(point, other)),
  ...samplePath(other, SAMPLE_MILES).map((point) => pointToPathMiles(point, path)));

const stop = (row, reason) => {
  throw new Error(`Survey ${row.id} (${row.name}) ${reason}; review its row in scripts/lib/surveyed-tornadoes.mjs again`);
};

function checkUnchanged(row, survey) {
  const { date, time } = epochToCst(survey.epoch);
  // One by one, because the two ends of a short track round to the same point.
  const [[from], [to]] = [survey.path[0], survey.path.at(-1)].map((point) => roundPath([point], END_DECIMALS));
  const found = { date, time, ef: survey.ef, lenMi: survey.lenMi };
  for (const [field, value] of Object.entries(found)) {
    if (row[field] !== value) stop(row, `now has ${field} ${JSON.stringify(value)}`);
  }
  for (const [field, point] of Object.entries({ from, to })) {
    if (distanceMiles(row[field], point) > 0) stop(row, `now has another ${field} point`);
  }
}

/** A listed tornado this close in time and place may be the same one under other figures. */
function checkNeighbours(row, survey, tornadoes) {
  const near = tornadoes.find((tornado) => !row.distinctFrom.includes(tornado.id)
    && minutesBetween(tornado.epoch, survey.epoch) <= MATCH.reviewedSurveyMinutes
    && milesApart(tornado.path, survey.path) <= MATCH.reviewedSurveyMiles);
  if (near) stop(row, `is close to ${near.id}, which may be the same tornado`);
}

/**
 * The reviewed surveys among `unlisted`, the lines in this state that fit no listed tornado and
 * whose office has filed. `surveys` are all lines read, `tornadoes` the listed ones.
 */
export function pickReviewed({ surveys, unlisted, tornadoes }, state, report) {
  const byId = new Map(surveys.map((survey) => [survey.objectId, survey]));
  const picked = new Set();
  for (const row of state.surveyedTornadoes) {
    const survey = byId.get(row.id);
    if (!row.states.includes(state.code)) {
      if (unlisted.includes(survey)) stop(row, `also touches ${state.name}`);
      continue;
    }
    if (Number(row.date.slice(0, 4)) <= SPC_LAST_YEAR) stop(row, 'is from a year that SPC now covers');
    if (!survey) stop(row, 'is gone');
    checkUnchanged(row, survey);
    if (!unlisted.includes(survey)) {
      report.add('surveyed-row-not-needed', {
        source: 'dat', id: row.id, reason: 'a listed tornado now has this survey line, or its office has nothing filed; remove the row',
      });
      continue;
    }
    checkNeighbours(row, survey, tornadoes);
    report.add('added-after-review', { source: 'dat', id: row.id, reason: row.evidence, name: row.name });
    picked.add(survey);
  }
  return picked;
}
