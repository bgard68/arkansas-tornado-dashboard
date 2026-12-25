// What storm reports say that the tornado list does not, and the last-night summary.
import { MATCH } from './config.mjs';
import { pointToPathMiles } from './geometry.mjs';
import { epochToCst, isoSeconds, minutesBetween } from './time.mjs';

const position = (report) => [report.lat, report.lon];

const describesTrack = (report, tornado) => minutesBetween(report.epoch, tornado.epoch) <= MATCH.reportMinutes
  && pointToPathMiles(position(report), tornado.path) <= MATCH.reportMiles;

/** Tornado reports with no track near them in time and place: unconfirmed, so never counted. */
export function reportsWithoutTrack(reports, tornadoes, buildReport) {
  for (const report of reports.filter((entry) => entry.isTornado)) {
    if (tornadoes.some((tornado) => describesTrack(report, tornado))) continue;
    buildReport.add('report-without-track', {
      source: 'iem', id: `${isoSeconds(report.epoch)} ${report.place}`,
      reason: 'tornado storm report with no track; not added as a path',
      county: report.county, lat: report.lat, lon: report.lon, from: report.source, remark: report.remark.slice(0, 160),
    });
  }
}

/** Recent tornadoes nobody reported: worth a look, but not wrong in itself. */
export function tracksWithoutReport(reports, tornadoes, buildReport) {
  const tornadoReports = reports.filter((entry) => entry.isTornado);
  for (const tornado of tornadoes) {
    if (tornadoReports.some((report) => describesTrack(report, tornado))) continue;
    buildReport.add('track-without-report', {
      source: tornado.source, id: tornado.sourceId, reason: 'no tornado storm report from the state near this track',
      ...epochToCst(tornado.epoch), startState: tornado.startState,
    });
  }
}

/** A tornado counts as confirmed only with a record of its own, not from a storm report. */
export function summariseNight({ night, checkedAt, tornadoes, reports, warnings }) {
  const inNight = ({ epoch }) => epoch >= night.start && epoch < night.end;
  return {
    nightOf: night.nightOf,
    windowStart: isoSeconds(night.start),
    windowEnd: isoSeconds(night.end),
    checkedAt,
    confirmedTornadoes: tornadoes.filter(inNight).length,
    warnings,
    reports: reports.filter(inNight).map(({ epoch, type, place, county, lat, lon, remark }) => (
      { time: isoSeconds(epoch), type, place, county, lat, lon, remark })),
  };
}
