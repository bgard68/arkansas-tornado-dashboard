// How old the data is, and where it comes from.
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});
  const { el } = UI;

  const STALE_AFTER_DAYS = 7;

  /** The header line. It uses the older of the two times, so it never sounds fresher than it is. */
  function showFreshness(container, { generatedAt, lastNight: { checkedAt } }, now) {
    const oldest = Date.parse(checkedAt) < Date.parse(generatedAt) ? checkedAt : generatedAt;
    const age = Core.wholeDaysBetween(oldest, now);
    const isStale = age > STALE_AFTER_DAYS;
    container.classList.toggle('stale', isStale);
    container.textContent = isStale
      ? `Data is ${Core.formatNumber(age)} days old. Newer tornadoes are missing.`
      : `Data as of ${Core.formatInstantCst(oldest)}`;
  }

  const listFormat = new Intl.ListFormat('en-US');

  /** The data names offices by code, as in "nothing filed yet by LZK, JAN for 2026-08". */
  const nameOffices = (coverage) => coverage.replace(/\b[A-Z]{3}(?:, [A-Z]{3})*(?= for \d{4}-\d{2}\b)/g,
    (codes) => listFormat.format(codes.split(', ').map(Core.officeName)));

  function sourceItem({ name, url, coverage, retrieved }) {
    // validate.js already rejects anything but https; checking again keeps this link safe on its own.
    const href = Core.safeHttpsUrl(url);
    return el('li', {},
      href === null ? name : el('a', { href, rel: 'noopener noreferrer' }, name),
      `: ${nameOffices(coverage)} (retrieved ${Core.formatDate(retrieved)})`);
  }

  /** Names each state-line tornado whose casualties the source does not split by state. */
  function unsplitItem(tornado, index) {
    const where = index.labels(tornado.cities.length > 0 ? tornado.cities : tornado.counties).join(', ');
    return el('li', {}, `${where}, ${Core.formatDate(tornado.date)}: ${Core.plural(tornado.inj, 'injury', 'injuries')} and ${
      Core.plural(tornado.fat, 'death')} on the whole track, with no ${Core.shownState().name}-only split.`);
  }

  function showSources(container, { sources, generatedAt, lastNight, tornadoes }, index) {
    const unsplit = tornadoes.filter(Core.lacksStateSplit);
    container.replaceChildren(
      el('p', {}, `Data built ${Core.formatInstantCst(generatedAt)}. Last night checked ${Core.formatInstantCst(lastNight.checkedAt)}.`),
      el('ul', {}, sources.map(sourceItem)),
      ...(unsplit.length === 0 ? [] : [
        el('p', {}, `These state-line tornadoes count in full in the ${Core.shownState().name} totals:`),
        el('ul', {}, unsplit.map((tornado) => unsplitItem(tornado, index))),
      ]),
    );
  }

  Object.assign(UI, { showFreshness, showSources });
})();
