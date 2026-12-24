// The legend under the map: line samples at the width the map is using now.
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});
  const { el } = UI;

  // EF0 to EF5, then unknown.
  const RATINGS = [...Core.EF_LEVELS.filter((ef) => ef !== Core.UNKNOWN_EF), Core.UNKNOWN_EF];

  const entry = (sample, text) => el('li', {}, sample, text);
  const symbol = (name) => el('span', { class: name, 'aria-hidden': 'true' });

  function createLegend(container) {
    let tier;
    let warned = false;

    function draw() {
      container.replaceChildren(
        el('h2', { class: 'legend-title' }, 'Rating, whole track'),
        el('ul', { class: 'legend' },
          RATINGS.map((ef) => entry(UI.lineSample(ef, { tier }), Core.efLabel(ef))),
          entry(symbol('dot-sample'), 'One known location'),
          entry(UI.lineSample(1, { uncertain: true }), 'Hollow: location unreliable'),
          warned ? entry(symbol('warned-sample'), 'Warned area, not a tornado path') : null,
          el('li', { class: 'note' }, 'F before Feb 2007')),
      );
    }

    draw();
    return {
      update({ showWarned }) {
        if (showWarned === warned) return;
        warned = showWarned;
        draw();
      },
      setTier(next) {
        tier = next;
        draw();
      },
    };
  }

  Object.assign(UI, { createLegend });
})();
