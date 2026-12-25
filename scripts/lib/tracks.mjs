// Gives every listed tornado its best line, and turns surveys nobody lists yet into tornadoes.
import { COORDINATE_DECIMALS } from './config.mjs';
import { addCountyPoints, matchCountyRows } from './county-rows.mjs';
import { isCovered } from './coverage.mjs';
import { pathToShapeMiles, roundPath } from './geometry.mjs';
import { countiesInAccounts } from './narrative.mjs';
import { pickReviewed, SURVEY_NOTE } from './reviewed-surveys.mjs';
import { ARKANSAS } from './states.mjs';
import { attachSurveyLines, surveyToTornado } from './surveys.mjs';
import { epochToCst } from './time.mjs';

/** Published precision, so that every later test uses exactly the points in the file. */
function roundTrack(tornado) {
  const path = roundPath(tornado.path, COORDINATE_DECIMALS);
  return { ...tornado, path, geom: path.length === 1 ? 'point' : tornado.geom };
}

/**
 * Lines come from, best first: the damage survey, NCEI's county rows, the recorded ends.
 * A survey that fits no listed tornado is added when its office has not filed with NCEI for that
 * month, or when it was reviewed and approved. Any other goes to the report.
 */
export function drawTracks({ listed, surveys, countyRows, filed, until }, { counties, stateLookup, state = ARKANSAS }, report) {
  const matched = listed.map((tornado) => matchCountyRows(tornado, countyRows, report));
  const { tornadoes, unused } = attachSurveyLines(matched, surveys.filter((survey) => survey.epoch < until), report);

  const hitsState = (survey) => counties.some((county) => pathToShapeMiles(survey.path, county.polygons) === 0);
  const { true: unlisted = [], false: added = [] } = Object.groupBy(
    unused.filter(hitsState), (survey) => isCovered(survey, filed, state));
  const reviewed = pickReviewed({ surveys, unlisted, tornadoes }, state, report);
  for (const survey of unlisted.filter((entry) => !reviewed.has(entry))) {
    report.add('survey-not-listed', {
      source: 'dat', id: survey.objectId, reason: `survey line in ${state.name} that fits no listed tornado; not added`,
      name: survey.name, ...epochToCst(survey.epoch), ef: survey.ef, lenMi: survey.lenMi,
      from: survey.path[0], to: survey.path.at(-1),
    });
  }
  return [
    ...tornadoes.map((tornado) => addCountyPoints(tornado, report)),
    ...added.map((survey) => surveyToTornado(survey, stateLookup, state)),
    ...[...reviewed].map((survey) => ({ ...surveyToTornado(survey, stateLookup, state), notes: [SURVEY_NOTE] })),
  ].map((tornado) => ({
    ...roundTrack(tornado), narrativeCounties: countiesInAccounts(tornado.accounts ?? [], counties, state.countyWords),
  }));
}
