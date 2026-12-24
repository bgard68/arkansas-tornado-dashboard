// Gives every listed tornado its best line, and turns surveys nobody lists yet into tornadoes.
import { COORDINATE_DECIMALS } from './config.mjs';
import { addCountyPoints, matchCountyRows } from './county-rows.mjs';
import { isCovered } from './coverage.mjs';
import { pathToShapeMiles, roundPath } from './geometry.mjs';
import { countiesNamed } from './narrative.mjs';
import { attachSurveyLines, surveyToTornado } from './surveys.mjs';
import { epochToCst } from './time.mjs';

/** Published precision, so that every later test uses exactly the points in the file. */
function roundTrack(tornado) {
  const path = roundPath(tornado.path, COORDINATE_DECIMALS);
  return { ...tornado, path, geom: path.length === 1 ? 'point' : tornado.geom };
}

/**
 * Lines come from, best first: the damage survey, NCEI's county rows, the recorded ends.
 * A survey that fits no listed tornado is added only when its office has not filed with NCEI for
 * that month; otherwise it goes to the report.
 */
export function drawTracks({ listed, surveys, countyRows, filed, until }, { counties, stateLookup }, report) {
  const matched = listed.map((tornado) => matchCountyRows(tornado, countyRows, report));
  const { tornadoes, unused } = attachSurveyLines(matched, surveys.filter((survey) => survey.epoch < until), report);

  const hitsArkansas = (survey) => counties.some((county) => pathToShapeMiles(survey.path, county.polygons) === 0);
  const { true: unlisted = [], false: added = [] } = Object.groupBy(
    unused.filter(hitsArkansas), (survey) => isCovered(survey, filed));
  for (const survey of unlisted) {
    report.add('survey-not-listed', {
      source: 'dat', id: survey.objectId, reason: 'survey line in Arkansas that fits no listed tornado; not added',
      name: survey.name, ...epochToCst(survey.epoch), ef: survey.ef, lenMi: survey.lenMi,
      from: survey.path[0], to: survey.path.at(-1),
    });
  }
  return [
    ...tornadoes.map((tornado) => addCountyPoints(tornado, report)),
    ...added.map((survey) => surveyToTornado(survey, stateLookup)),
  ].map((tornado) => ({
    ...roundTrack(tornado), narrativeCounties: countiesNamed((tornado.accounts ?? []).join(' '), counties),
  }));
}
