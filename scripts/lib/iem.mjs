// Iowa Environmental Mesonet: NWS local storm reports and tornado warnings.
import { COORDINATE_DECIMALS, NWS_OFFICES } from './config.mjs';
import { ARKANSAS, checkedLat, checkedLon, checkedNumber, cleanText } from './codes.mjs';
import { roundPath } from './geometry.mjs';
import { isoSeconds } from './time.mjs';
import { arkansasCountiesInWarning } from './ugc.mjs';

const TORNADO_REPORT = 'T';
/** Shown when the source leaves a text field empty, so one blank field cannot stop a refresh. */
const NOT_STATED = 'NOT STATED';

function epochOf(text, label) {
  const epoch = Date.parse(text);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(text) || Number.isNaN(epoch)) {
    throw new RangeError(`${label} is not a UTC time: ${JSON.stringify(text)}`);
  }
  return epoch;
}

/** Arkansas storm reports, in time order. */
export function readReports(features) {
  return features
    .map((feature) => feature.properties)
    .filter((row) => row.st === ARKANSAS)
    .map((row) => ({
      epoch: epochOf(row.valid, 'Report time'),
      isTornado: row.type === TORNADO_REPORT,
      type: cleanText(row.typetext, 60) || NOT_STATED,
      place: cleanText(row.city, 80),
      county: cleanText(row.county, 60),
      lat: checkedLat(row.lat),
      lon: checkedLon(row.lon),
      source: cleanText(row.source, 60),
      remark: cleanText(row.remark, 600),
    }))
    .sort((a, b) => a.epoch - b.epoch || a.place.localeCompare(b.place));
}

/** First issuance of a tornado warning; later rows are updates of the same warning. */
export const isTornadoWarning = (properties) => properties.phenomena === 'TO'
  && properties.significance === 'W' && properties.status === 'NEW';

function normaliseWarning({ properties, geometry }, counties) {
  if (geometry?.type !== 'MultiPolygon') throw new Error(`Unexpected warning geometry: ${geometry?.type}`);
  if (!NWS_OFFICES.includes(properties.wfo)) throw new Error(`Unexpected warning office: ${properties.wfo}`);
  const eventId = checkedNumber(properties.eventid, 1, 9_999, 'Warning number');
  return {
    id: `${properties.wfo}.TO.W.${String(eventId).padStart(4, '0')}`,
    office: properties.wfo,
    eventId,
    issued: isoSeconds(epochOf(properties.issue, 'Issue time')),
    expires: isoSeconds(epochOf(properties.expire, 'Expiry time')),
    basis: cleanText(properties.tornadotag, 40) || NOT_STATED,
    polygons: geometry.coordinates.map((rings) => rings.map((ring) => (
      roundPath(ring.map(([lon, lat]) => [checkedLat(lat), checkedLon(lon)]), COORDINATE_DECIMALS)))),
    counties,
  };
}

/**
 * Tornado warnings for Arkansas counties. The counties are the ones NWS named in the warning
 * text; the polygon is only for drawing, because its edges can clip counties never warned.
 */
export function readTornadoWarnings(features, warningTexts) {
  return features
    .filter((feature) => isTornadoWarning(feature.properties))
    .map((feature) => [feature, arkansasCountiesInWarning(warningTexts.get(feature.properties.product_id))])
    .filter(([, counties]) => counties.length > 0)
    .map(([feature, counties]) => normaliseWarning(feature, counties))
    .sort((a, b) => a.issued.localeCompare(b.issued) || a.id.localeCompare(b.id));
}
