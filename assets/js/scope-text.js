// Says in words what the current filters select, naming every active one.
// Pure code, no DOM.
(() => {
  'use strict';
  const Core = (globalThis.TornadoCore ??= {});

  function placePhrase(place, cityScope) {
    if (place === null) return `touched ${Core.shownState().name}`;
    if (place.type === 'county') return `recorded in ${place.label}`;
    if (cityScope === 'limits') return `listed for ${place.label}`; // by the drawn path or an official account
    return `passed within ${cityScope} miles of the center of ${place.label}`;
  }

  function ratingPhrase(minEf) {
    if (minEf === null) return null;
    return minEf === Math.max(...Core.EF_LEVELS) ? Core.efLabel(minEf) : `${Core.efLabel(minEf)} or stronger`;
  }

  function periodPhrase(period) {
    if (period === 'all') return null;
    const season = Core.SEASONS.find(({ id }) => id === period);
    return season ? season.label : Core.monthName(Number(period));
  }

  /** `place` is the entry from the place index, or null. */
  function describeScope(count, { fromYear, toYear, minEf, period, cityScope }, place) {
    return [
      `${count === 1 ? 'tornado' : 'tornadoes'} ${placePhrase(place, cityScope)}`,
      fromYear === toYear ? String(fromYear) : `${fromYear}-${toYear}`,
      ratingPhrase(minEf),
      periodPhrase(period),
    ].filter((part) => part !== null).join(', ');
  }

  Object.assign(Core, { describeScope });
})();
