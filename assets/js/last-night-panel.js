// The last-night card. All wording comes from last-night-text.js.
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});
  const { el, button } = UI;

  const listItem = (title, ...lines) => el('li', {}, el('strong', {}, title),
    lines.filter((line) => line !== '').map((line) => el('span', {}, line)));

  const section = (heading, items) => (items.length === 0 ? null
    : el('section', {}, el('h3', {}, heading), el('ul', { class: 'night-list' }, items)));

  function warningDetails(warnings, reports) {
    if (warnings.length + reports.length === 0) return null;
    const { name, area } = Core.shownState();
    return el('details', {},
      el('summary', {}, `Warnings and storm reports (${Core.formatNumber(warnings.length + reports.length)})`),
      el('div', { class: 'night-details', tabindex: 0, role: 'region', 'aria-label': 'Warnings and storm reports' },
        section(`${area.Many} under a tornado warning`, warnings.map(({ counties, times, basis }) => listItem(counties, times, basis))),
        section(`Storm reports in ${name}`, reports.map(({ title, time, remark }) => listItem(title, time, remark)))));
  }

  /** `night`, `parts`, `tornadoes`, `index` and `now` are what the wording is built from. */
  function createLastNightPanel({ container, night, parts, tornadoes, index, now, onToggleWarned, onChooseTornado }) {
    const { title, headline, sentences, confirmed, warnings, reports } = Core.describeLastNight(night, tornadoes, index, now, parts);
    const toggle = button('Show warned areas on map', { 'aria-pressed': 'false' }, onToggleWarned);
    const confirmedItem = (tornado) => el('li', {},
      button(UI.tornadoTime(tornado), { class: 'row-action' }, () => onChooseTornado(tornado)), UI.ratingMark(tornado),
      Core.showsAllStates() ? el('span', {}, Core.joinLabels(index.labels(tornado.counties))) : null);

    container.replaceChildren(...[
      el('h2', {}, title),
      el('p', { class: 'night-headline' }, headline),
      ...sentences.map((text) => el('p', {}, text)),
      section('Confirmed tornadoes', confirmed.map(confirmedItem)),
      warnings.length === 0 ? null : el('p', { class: 'warned-row' }, toggle, el('span', { class: 'warned-sample', 'aria-hidden': 'true' })),
      warningDetails(warnings, reports),
    ].filter(Boolean));

    return {
      update: ({ showWarned }) => toggle.setAttribute('aria-pressed', String(showWarned)),
    };
  }

  Object.assign(UI, { createLastNightPanel });
})();
