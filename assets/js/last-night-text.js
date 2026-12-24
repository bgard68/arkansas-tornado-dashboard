// Turns the `lastNight` data into the sentences shown in the card. Pure code, no DOM.
// A warning is never described as a tornado: only `confirmedTornadoes` says one happened.
(() => {
  'use strict';
  const Core = (globalThis.TornadoCore ??= {});

  // Forecast offices that cover Arkansas. An unlisted code is shown as it is.
  const OFFICES = { LZK: 'Little Rock', TSA: 'Tulsa', SHV: 'Shreveport', MEG: 'Memphis', JAN: 'Jackson' };
  // NWS shorthand spelled out. An unlisted type is shown as it is, in sentence case.
  const REPORT_TYPES = {
    'TSTM WND DMG': 'Thunderstorm wind damage',
    'TSTM WND GST': 'Thunderstorm wind gust',
    'NON-TSTM WND DMG': 'Wind damage, not from a thunderstorm',
    'NON-TSTM WND GST': 'Wind gust, not from a thunderstorm',
  };

  const sentenceCase = (text) => text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();

  /** "December 22-23, 2026" for the night that starts on `isoDate`. */
  function nightLabel(isoDate) {
    const start = new Date(`${isoDate}T00:00:00Z`);
    const end = new Date(start.getTime() + Core.DAY_MS);
    const monthDay = (date) => `${Core.monthName(date.getUTCMonth() + 1)} ${date.getUTCDate()}`;
    if (start.getUTCFullYear() !== end.getUTCFullYear()) {
      return `${monthDay(start)}, ${start.getUTCFullYear()} to ${monthDay(end)}, ${end.getUTCFullYear()}`;
    }
    if (start.getUTCMonth() !== end.getUTCMonth()) {
      return `${monthDay(start)} to ${monthDay(end)}, ${end.getUTCFullYear()}`;
    }
    return `${monthDay(start)}-${end.getUTCDate()}, ${end.getUTCFullYear()}`;
  }

  /** The page can be opened days after its data was built, so "last night" is only said when true. */
  function cardTitle(isoDate, now) {
    const nextDay = Core.cstToInstant(isoDate) + Core.DAY_MS;
    const isLastNight = now >= nextDay && now < nextDay + Core.DAY_MS;
    return isLastNight ? `Last night (${nightLabel(isoDate)})` : `Night of ${nightLabel(isoDate)}`;
  }

  /** Tornadoes in the data set inside last night's window; the end is not included. */
  function lastNightTornadoes(tornadoes, night) {
    const start = Date.parse(night.windowStart);
    const end = Date.parse(night.windowEnd);
    return tornadoes.filter(({ date, time }) => {
      if (time === null) return date === night.nightOf;
      const at = Core.cstToInstant(date, time);
      return at >= start && at < end;
    });
  }

  function surveySentence(count, mapped) {
    if (count === 0) return 'Damage surveys can still add one in the coming days.';
    if (mapped === 0) return 'No path has been published yet, so none is drawn on the map.';
    if (mapped < count) return `${Core.formatNumber(mapped)} of ${Core.formatNumber(count)} have a path on the map so far.`;
    return 'Ratings and paths are preliminary.';
  }

  const warningSentence = (count) => (count === 0
    ? 'No tornado warning touched Arkansas.'
    : `${Core.plural(count, 'tornado warning')} touched Arkansas. A warned area is not a confirmed path.`);

  const describeWarning = (warning, index) => ({
    counties: index.labels(warning.counties).join(', '),
    times: Core.formatRangeCst(warning.issued, warning.expires),
    basis: `${sentenceCase(warning.basis)}, NWS ${OFFICES[warning.office] ?? warning.office}`,
  });

  const describeReport = (report) => ({
    title: [
      REPORT_TYPES[report.type] ?? sentenceCase(report.type),
      report.place,
      report.county ? `${report.county} County` : null,
    ].filter(Boolean).join(', '),
    time: Core.formatInstantCst(report.time),
    remark: report.remark ?? '',
  });

  /** `now` is the reader's clock in milliseconds. */
  function describeLastNight(night, tornadoes, index, now) {
    const count = night.confirmedTornadoes;
    const confirmed = count === 0 ? [] : lastNightTornadoes(tornadoes, night);
    return {
      title: cardTitle(night.nightOf, now),
      headline: count === 0
        ? 'No confirmed Arkansas tornado'
        : Core.plural(count, 'confirmed Arkansas tornado', 'confirmed Arkansas tornadoes'),
      sentences: [
        `As of ${Core.formatInstantCst(night.checkedAt)}. ${surveySentence(count, confirmed.length)}`,
        warningSentence(night.warnings.length),
      ],
      confirmed,
      warnings: [...night.warnings]
        .sort((a, b) => Date.parse(a.issued) - Date.parse(b.issued) || a.id.localeCompare(b.id))
        .map((warning) => describeWarning(warning, index)),
      reports: night.reports.map(describeReport),
    };
  }

  Object.assign(Core, { describeLastNight, describeWarning });
})();
