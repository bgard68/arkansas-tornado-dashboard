// How old the data is, and where it comes from.
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});
  const { el } = UI;

  const STALE_AFTER_DAYS = 7;

  /** The header line. It uses the older of the two times, so it never sounds fresher than it is. */
  function showFreshness(container, { generatedAt, lastNight: { checkedAt }, parts = [] }, now) {
    const oldest = Date.parse(checkedAt) < Date.parse(generatedAt) ? checkedAt : generatedAt;
    const age = Core.wholeDaysBetween(oldest, now);
    const isStale = age > STALE_AFTER_DAYS;
    container.classList.toggle('stale', isStale);
    container.textContent = isStale
      ? `Data is ${Core.formatNumber(age)} days old. Newer tornadoes are missing.`
      : `${parts.length > 1 ? 'Oldest data' : 'Data'} as of ${Core.formatInstantCst(oldest)}`;
  }

  const listFormat = new Intl.ListFormat('en-US');

  /** The data names offices by code, as in "nothing filed yet by LZK, JAN for 2026-08". */
  const nameOffices = (coverage) => coverage.replace(/\b[A-Z]{3}(?:, [A-Z]{3})*(?= for \d{4}-\d{2}\b)/g,
    (codes) => listFormat.format(codes.split(', ').map(Core.officeName)));

  function link(url, text) {
    // validate.js already rejects anything but https; checking again keeps this link safe on its own.
    const href = Core.safeHttpsUrl(url);
    return href === null ? text : el('a', { href, rel: 'noopener noreferrer' }, text);
  }

  const describeUse = ({ coverage, retrieved }) => `${nameOffices(coverage)} (retrieved ${Core.formatDate(retrieved)})`;

  const sourceItem = (source) => el('li', {}, link(source.url, source.name), `: ${describeUse(source)}`);

  /** One source of all states: said once where the states' files say the same, and by state where not. */
  function sharedSourceItem(id, parts) {
    const uses = parts.flatMap(({ state, sources }) => sources.filter((source) => source.id === id).map((source) => ({
      state, ...source, coverage: source.coverage.replace(state.name, "Each state's"),
    })));
    const [{ name, url }] = uses;
    const oneAddress = uses.every((use) => use.url === url);
    const groups = Core.groupParts(uses, describeUse);
    const states = (members) => (oneAddress ? Core.stateNames(members)
      : members.flatMap((use, i) => [i === 0 ? '' : ', ', link(use.url, use.state.name)]));
    return el('li', {}, oneAddress ? link(url, name) : name,
      groups.length === 1 && oneAddress ? `: ${groups[0].text}`
        : el('ul', {}, groups.map(({ text, parts: members }) => el('li', {}, states(members), `: ${text}`))));
  }

  /** Names each state-line tornado whose casualties the source does not split by state. */
  function unsplitItem(tornado, index) {
    const where = Core.joinLabels(index.labels(tornado.cities.length > 0 ? tornado.cities : tornado.counties));
    return el('li', {}, `${where}, ${Core.formatDate(tornado.date)}: ${Core.plural(tornado.inj, 'injury', 'injuries')} and ${
      Core.plural(tornado.fat, 'death')} on the whole track, with no ${Core.showsAllStates() ? 'split by state' : `${Core.shownState().name}-only split`}.`);
  }

  function showSources(container, { sources, generatedAt, lastNight, tornadoes, parts }, index) {
    const own = parts ?? [{ generatedAt, checkedAt: lastNight.checkedAt }];
    const unsplit = tornadoes.filter(Core.lacksStateSplit);
    container.replaceChildren(
      el('p', {}, `Data built ${Core.describeTimes(own, 'generatedAt')}. Last night checked ${Core.describeTimes(own, 'checkedAt')}.`),
      el('ul', {}, sources.map((source) => (parts ? sharedSourceItem(source.id, parts) : sourceItem(source)))),
      ...(unsplit.length === 0 ? [] : [
        el('p', {}, `These state-line tornadoes count in full in the ${Core.stateWord('adjective')} totals:`),
        el('ul', {}, unsplit.map((tornado) => unsplitItem(tornado, index))),
      ]),
    );
  }

  Object.assign(UI, { showFreshness, showSources });
})();
