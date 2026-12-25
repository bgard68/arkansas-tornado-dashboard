// Puts the shown state into the texts that index.html holds. They are written for Arkansas,
// so nothing changes there. The attributes used:
//   data-state-name       the state's name
//   data-area-word        "county" in one of the four forms in states.js
//   data-home-state-only  true for Arkansas alone, so hidden for the others
//   data-other-states     the opposite
(() => {
  'use strict';
  const UI = (globalThis.TornadoUI ??= {});

  const each = (selector, change) => document.querySelectorAll(selector).forEach(change);

  function writeState({ name, area, example }) {
    each('[data-state-name]', (node) => { node.textContent = name; });
    each('[data-area-word]', (node) => { node.textContent = area[node.dataset.areaWord]; });
    each('[data-home-state-only]', (node) => { node.hidden = true; });
    each('[data-other-states]', (node) => { node.hidden = false; });
    document.title = document.title.replace('Arkansas', name);
    document.getElementById('place-input').placeholder = `Search, such as ${example}`;
    document.getElementById('place-list').setAttribute('aria-label', `${area.Many} and cities`);
  }

  function showStateWords(state, homeState) {
    if (state !== homeState) writeState(state);
    delete document.documentElement.dataset.statePending; // set by theme.js
  }

  Object.assign(UI, { showStateWords });
})();
