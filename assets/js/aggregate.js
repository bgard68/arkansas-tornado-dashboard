// Totals and rankings over a list of tornadoes. Pure code, no DOM.
(() => {
  'use strict';
  const Core = (globalThis.TornadoCore ??= {});

  // Dates and times are zero-padded, so text order is time order.
  const momentKey = (tornado) => `${tornado.date} ${tornado.time ?? ''}`;
  const isLater = (a, b) => momentKey(a) > momentKey(b);

  // Deaths and injuries are Arkansas figures; the rating is for the whole track.
  function tally(tornadoes) {
    const totals = { count: 0, strong: 0, deaths: 0, injuries: 0 };
    for (const tornado of tornadoes) {
      const { fat, inj } = Core.inArkansas(tornado);
      totals.count += 1;
      totals.strong += tornado.ef >= Core.STRONG_EF ? 1 : 0;
      totals.deaths += fat;
      totals.injuries += inj;
    }
    return totals;
  }

  const pickTop = (tornadoes, beats) => tornadoes
    .reduce((best, tornado) => (best === null || beats(tornado, best) ? tornado : best), null);

  function summarize(tornadoes) {
    return {
      ...tally(tornadoes),
      latest: pickTop(tornadoes, isLater),
      // On a tie the more recent tornado is shown.
      strongest: pickTop(
        tornadoes.filter((t) => t.ef !== Core.UNKNOWN_EF),
        (a, b) => a.ef > b.ef || (a.ef === b.ef && isLater(a, b)),
      ),
      withoutSplit: tornadoes.filter(Core.lacksArkansasSplit).length,
      preliminary: tornadoes.filter(({ prelim }) => prelim).length,
    };
  }

  /** Years that hold preliminary rows, oldest first. */
  const preliminaryYears = (tornadoes) => (
    [...new Set(tornadoes.filter(({ prelim }) => prelim).map(({ year }) => year))].sort((a, b) => a - b));

  /** One row per year from first to last, years with none included. */
  function countByYear(tornadoes, fromYear, toYear) {
    return Array.from({ length: toYear - fromYear + 1 }, (_, i) => {
      const year = fromYear + i;
      return { year, ...tally(tornadoes.filter((t) => t.year === year)) };
    });
  }

  function countByMonth(tornadoes) {
    return Array.from({ length: 12 }, (_, i) => (
      { month: i + 1, ...tally(tornadoes.filter((t) => t.month === i + 1)) }
    ));
  }

  /** `field` is 'counties' or 'cities'. Places that were not hit are left out. */
  function rankPlaces(tornadoes, field, index) {
    const hits = new Map();
    for (const tornado of tornadoes) {
      for (const id of tornado[field]) {
        if (!hits.has(id)) hits.set(id, []);
        hits.get(id).push(tornado);
      }
    }
    return [...hits].map(([id, list]) => ({
      id,
      label: index.get(id).label,
      ...tally(list),
    }));
  }

  Object.assign(Core, { momentKey, summarize, preliminaryYears, countByYear, countByMonth, rankPlaces });
})();
