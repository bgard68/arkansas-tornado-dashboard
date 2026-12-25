// Headline numbers for the current selection.
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});
  const { el } = UI;

  const tile = (kind, label, value, ...details) => el('div', { class: `tile ${kind}` },
    el('dt', {}, label), el('dd', { class: 'value' }, value),
    details.filter((detail) => detail !== '').map((detail) => el('dd', { class: 'detail' }, detail)));

  function heroTile({ count, preliminary }, { filters, place, tornadoes }) {
    const years = Core.preliminaryYears(tornadoes).join(', ');
    return tile('hero', 'Tornadoes', Core.formatNumber(count), Core.describeScope(count, filters, place),
      preliminary === 0 ? '' : `Includes ${Core.formatNumber(preliminary)} preliminary from ${years}`);
  }

  function tilesFor(summary, view) {
    const { count, strong, deaths, injuries, strongest, latest } = summary;
    const inState = `in ${Core.shownState().name}`;
    return [
      heroTile(summary, view),
      tile('number', 'EF2 or stronger', Core.formatNumber(strong), count === 0 ? '' : `${Math.round((strong / count) * 100)}% of total`),
      tile('number', 'Deaths', Core.formatNumber(deaths), inState),
      tile('number', 'Injuries', Core.formatNumber(injuries), inState),
      strongest === null ? tile('text', 'Strongest', 'None')
        : tile('text', 'Strongest', Core.efLabel(strongest.ef), Core.formatDate(strongest.date)),
      latest === null ? tile('text', 'Most recent', 'None')
        : tile('text', 'Most recent', Core.formatDate(latest.date), `${latest.ef === Core.UNKNOWN_EF ? 'Rating unknown' : Core.efLabel(latest.ef)}${latest.prelim ? ', preliminary' : ''}`),
    ];
  }

  function splitNoteText(withoutSplit) {
    if (withoutSplit === 0) return '';
    const reason = withoutSplit === 1 ? 'its source gives' : 'their sources give';
    return `Totals include whole-track deaths and injuries for ${Core.plural(withoutSplit, 'state-line tornado', 'state-line tornadoes')}, because ${reason} no ${Core.shownState().name} split.`;
  }

  function createStatTiles(container) {
    const tiles = el('dl', { class: 'tiles' });
    const splitNote = el('p', { class: 'note' });
    container.replaceChildren(tiles, splitNote);
    return {
      update(view) {
        const summary = Core.summarize(view.tornadoes);
        tiles.replaceChildren(...tilesFor(summary, view));
        splitNote.textContent = splitNoteText(summary.withoutSplit);
        splitNote.hidden = summary.withoutSplit === 0;
      },
    };
  }

  Object.assign(UI, { createStatTiles });
})();
