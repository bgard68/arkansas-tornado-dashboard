// Puts the shown state into the texts that index.html holds. They are written for Arkansas,
// so nothing changes there. The attributes used:
//   data-state-name       the state's name; with "adjective" or "Adjective", the form before a noun
//   data-area-word        "county" in one of the forms in states.js
//   data-home-state-only  true for Arkansas alone, so hidden for the others
//   data-other-states     the opposite
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});

  const MIXED_REVIEW = 'Only the lists for Arkansas were checked against written accounts, which added or removed a few towns. The others come from the drawn paths alone.';

  const each = (selector, change) => document.querySelectorAll(selector).forEach(change);

  function writeState(state) {
    const { area, example } = state;
    each('[data-state-name]', (node) => { node.textContent = Core.stateWord(node.dataset.stateName || 'name', state); });
    each('[data-area-word]', (node) => { node.textContent = area[node.dataset.areaWord]; });
    each('[data-home-state-only]', (node) => { node.hidden = true; });
    each('[data-other-states]', (node) => { node.hidden = false; });
    if (state === Core.ALL_STATES) each('[data-other-states]', (node) => { node.textContent = MIXED_REVIEW; });
    document.title = document.title.replace('Arkansas', Core.stateWord('Adjective', state));
    document.getElementById('place-input').placeholder = `Search, such as ${example}`;
    document.getElementById('place-list').setAttribute('aria-label', `${area.ManyListed} and cities`);
  }

  function showStateWords(state, homeState) {
    if (state !== homeState) writeState(state);
    document.documentElement.dataset.shownState = state.code; // for layout.css
    delete document.documentElement.dataset.statePending; // set by theme.js
  }

  Object.assign(UI, { showStateWords });
})();
