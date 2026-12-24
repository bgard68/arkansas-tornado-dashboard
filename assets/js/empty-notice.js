// The message over the map when no tornado matches the filters.
(() => {
  'use strict';
  const UI = (globalThis.TornadoUI ??= {});

  function createEmptyNotice({ container, onReset }) {
    container.replaceChildren(
      UI.el('p', {}, 'No tornadoes match these filters.'),
      UI.button('Reset filters', {}, onReset),
    );
    return { update: ({ tornadoes }) => { container.hidden = tornadoes.length > 0; } };
  }

  Object.assign(UI, { createEmptyNotice });
})();
