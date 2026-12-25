// NWS Damage Assessment Toolkit: surveyed tornado lines, and giving them to listed tornadoes.
import { MATCH } from './config.mjs';
import { checkedId, checkedLat, checkedLon, cleanText, UNRATED } from './codes.mjs';
import { distanceMiles } from './geometry.mjs';
import { combineImpacts, readImpact } from './impact.mjs';
import { ARKANSAS } from './states.mjs';
import { epochToCst, minutesBetween } from './time.mjs';

/** Surveys of tornadoes that hit nothing have no rating; most offices write "UNKNOWN", some this. */
const NOT_RATED = 'N/A';
/** Lines that are damage swaths of other kinds, not tornadoes. */
const NOT_TORNADO = new Set(['TSTM/Wind']);

/** The toolkit stores -99 for "not entered". */
const NOT_ENTERED = -99;
const entered = (value) => (value === null || value === NOT_ENTERED ? 0 : value);

/** A few widths have a minus sign. That says nothing usable, so the width counts as not entered, and the report says so. */
function enteredWidth({ objectid, width }, report) {
  if (entered(width) >= 0) return entered(width);
  report.add('unusable-width', { source: 'dat', id: String(objectid), reason: 'negative width, read as not entered', width });
  return 0;
}

function normaliseSurvey({ attributes, geometry }, report) {
  if (geometry?.paths?.length !== 1) throw new RangeError(`has ${geometry?.paths?.length ?? 0} line parts, expected 1`);
  const epoch = attributes.starttime ?? attributes.stormdate;
  if (!Number.isInteger(epoch)) throw new RangeError('has no start time');
  const impact = readImpact({
    rating: attributes.efscale === NOT_RATED ? 'UNKNOWN' : attributes.efscale, inj: entered(attributes.injuries), fat: entered(attributes.fatalities),
    lenMi: entered(attributes.length), widYd: enteredWidth(attributes, report),
  });
  return {
    objectId: checkedId(attributes.objectid, /^\d{1,12}$/, 'Survey number'),
    name: cleanText(attributes.event_id, 80),
    /** Usually one NWS office; "LZK,MEG" when two surveyed the track. */
    offices: cleanText(attributes.wfo, 40).split(/[,\s]+/).filter(Boolean),
    epoch,
    ...impact, lenMi: Number(impact.lenMi.toFixed(2)),
    path: geometry.paths[0].map(([lon, lat]) => [checkedLat(lat), checkedLon(lon)]),
  };
}

/** How far outside a state, in degrees, a survey line may lie and still belong to one of its tornadoes. */
const SURVEY_MARGIN = 0.25;

/** Survey lines at or near a state; the search box holds those of other states too. */
export const surveysNear = ({ south, north, west, east }, features) => features.filter(({ geometry }) => (
  !geometry?.paths || geometry.paths.flat().some(([lon, lat]) => (
    lat >= south - SURVEY_MARGIN && lat <= north + SURVEY_MARGIN
    && lon >= west - SURVEY_MARGIN && lon <= east + SURVEY_MARGIN))));

/** Survey lines for tornadoes, in time order. */
export function readSurveys(features, report) {
  const surveys = [];
  for (const feature of features) {
    const { objectid, efscale, event_id: name } = feature.attributes;
    if (NOT_TORNADO.has(efscale)) {
      report.add('excluded', { source: 'dat', id: String(objectid), reason: `not a tornado: ${efscale}`, name });
      continue;
    }
    try {
      surveys.push(normaliseSurvey(feature, report));
    } catch (error) {
      // The checks throw RangeError for a bad value; any other error is a bug.
      if (!(error instanceof RangeError)) throw error;
      report.add('rejected-row', { source: 'dat', id: String(objectid), reason: error.message, blocking: true });
    }
  }
  return surveys.sort((a, b) => a.epoch - b.epoch || a.objectId.localeCompare(b.objectId));
}

/**
 * How well one line, or two that continue each other, fits a tornado; [] when it does not.
 * Some surveys were drawn from the end to the start, so both directions are tried.
 */
function fits(tornado, parts) {
  const drawn = parts.flatMap((part) => part.path);
  const minutes = minutesBetween(tornado.epoch, parts[0].epoch);
  return [drawn, drawn.toReversed()].map((path) => ({
    parts, path, minutes,
    start: distanceMiles(tornado.path[0], path[0]),
    end: distanceMiles(tornado.path.at(-1), path.at(-1)),
  })).filter(({ start, end }) => {
    const worst = Math.max(start, end);
    return (worst <= MATCH.surveyMiles && minutes <= MATCH.surveyMinutes)
      || (worst <= MATCH.sameTrackMiles && minutes <= MATCH.sameTrackMinutes);
  });
}

const singleLines = (surveys) => surveys.map((survey) => [survey]);

/**
 * Pairs where the second line starts where and after the first ends: one track surveyed in two parts.
 * A second line that starts where the first starts is not a continuation; joined, the path would run back.
 */
function joinedLines(surveys) {
  return surveys.flatMap((first) => surveys
    .filter((next) => next !== first && next.epoch >= first.epoch
      && minutesBetween(next.epoch, first.epoch) <= MATCH.countyLineMinutes
      && distanceMiles(first.path.at(-1), next.path[0]) <= MATCH.surveyMiles
      && distanceMiles(first.path[0], next.path[0]) > MATCH.sameStartMiles)
    .map((next) => [first, next]));
}

/** Fits at the right time come first, then the closest. */
function byQuality(a, b) {
  const mistimed = (found) => Number(found.minutes > MATCH.surveyMinutes);
  return mistimed(a) - mistimed(b) || (a.start + a.end) - (b.start + b.end);
}

function differences(tornado, { parts, minutes }) {
  const { ef, inj, fat, widYd } = combineImpacts(parts);
  const found = {};
  for (const [key, value] of Object.entries({ ef, inj, fat, widYd })) {
    if (tornado[key] !== value) found[key] = { [tornado.source]: tornado[key], dat: value };
  }
  if (minutes > MATCH.surveyMinutes) {
    found.time = { [tornado.source]: epochToCst(tornado.epoch), dat: epochToCst(parts[0].epoch) };
  }
  return found;
}

function useLine(tornado, found, report) {
  const ids = found.parts.map((part) => part.objectId).join('+');
  report.add('matched', {
    source: tornado.source, id: tornado.sourceId, reason: `line taken from survey ${ids} ${found.parts[0].name}`.trim(),
    startMiles: Number(found.start.toFixed(2)), endMiles: Number(found.end.toFixed(2)), minutes: found.minutes,
  });
  const conflicts = differences(tornado, found);
  if (Object.keys(conflicts).length > 0) {
    report.add('survey-differs', {
      source: tornado.source, id: tornado.sourceId, reason: `differs from survey ${ids}; own value kept`, ...conflicts,
    });
  }
  const notes = [...(tornado.notes ?? [])];
  if (conflicts.ef && conflicts.ef.dat !== UNRATED) {
    notes.push(`The NWS damage survey lists this tornado as EF${conflicts.ef.dat}. `
      + `The rating shown is from ${tornado.source.toUpperCase()}.`);
  }
  return { ...tornado, path: found.path, geom: 'survey', notes };
}

/**
 * Gives each listed tornado the line, or joined pair, surveyed for it. The best fits are given out
 * first, so the result does not depend on the order of the list, and no survey line is used twice.
 * The listed values stay; only the line is replaced.
 */
export function attachSurveyLines(tornadoes, surveys, report) {
  const unused = new Set(surveys);
  const matches = new Map();
  const candidates = tornadoes.flatMap((tornado) => {
    const nearby = surveys.filter((survey) => minutesBetween(survey.epoch, tornado.epoch) <= MATCH.sameTrackMinutes);
    return [...singleLines(nearby), ...joinedLines(nearby)]
      .flatMap((parts) => fits(tornado, parts)).map((found) => ({ tornado, ...found }));
  });
  for (const found of candidates.sort(byQuality)) {
    if (matches.has(found.tornado) || !found.parts.every((part) => unused.has(part))) continue;
    matches.set(found.tornado, found);
    found.parts.forEach((part) => unused.delete(part));
  }
  const surveysBegin = surveys[0]?.epoch ?? Infinity;
  for (const tornado of tornadoes.filter((entry) => !matches.has(entry) && entry.epoch >= surveysBegin)) {
    report.add('no-survey-line', { source: tornado.source, id: tornado.sourceId, reason: 'no survey line matches' });
  }
  return {
    tornadoes: tornadoes.map((tornado) => (
      matches.has(tornado) ? useLine(tornado, matches.get(tornado), report) : tornado)),
    unused: [...unused],
  };
}

/** A surveyed track that no list covers yet, as a tornado of its own. */
export function surveyToTornado(survey, stateLookup, state = ARKANSAS) {
  const startState = stateLookup.stateAt(survey.path[0]);
  if (!startState) throw new Error(`Survey ${survey.objectId} starts outside ${state.name} and its neighbours`);
  const multiState = survey.path.some((point) => !stateLookup.inState(point));
  const { objectId, epoch, ef, inj, fat, lenMi, widYd, path } = survey;
  return {
    id: `dat-${objectId}`, sourceId: objectId,
    ...epochToCst(epoch), epoch, ef, inj, fat, lenMi, widYd, path, geom: 'survey',
    officialCounties: [],
    startState, multiState,
    // The toolkit gives one total per track, so there is no official share for the state.
    ...(multiState && { [state.shareKey]: null }),
    source: 'dat', prelim: true,
  };
}
