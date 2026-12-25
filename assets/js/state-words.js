// Puts the shown state into the texts that index.html holds, which are written for Arkansas.
// It may be called again for another state. The attributes used:
//   data-state-name       the state's name; with "adjective" or "Adjective", the form before a noun
//   data-area-word        "county" in one of the forms in states.js
//   data-home-state-only  true for Arkansas alone, so hidden for the others
//   data-other-states     the opposite
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});

  const MIXED_REVIEW = 'Only the lists for Arkansas were checked against written accounts, which added or removed a few towns. The others come from the drawn paths alone.';

  // What index.html says, kept so that it can come back after a page with all states.
  let homeTitle = null;
  const ownTexts = new WeakMap();
  function ownTextOf(node) {
    if (!ownTexts.has(node)) ownTexts.set(node, node.textContent);
    return ownTexts.get(node);
  }

  const each = (selector, change) => document.querySelectorAll(selector).forEach(change);

  function writeState(state, homeState) {
    const { area, example } = state;
    each('[data-state-name]', (node) => { node.textContent = Core.stateWord(node.dataset.stateName || 'name', state); });
    each('[data-area-word]', (node) => { node.textContent = area[node.dataset.areaWord]; });
    each('[data-home-state-only]', (node) => { node.hidden = state !== homeState; });
    each('[data-other-states]', (node) => {
      const own = ownTextOf(node);
      node.hidden = state === homeState;
      node.textContent = state === Core.ALL_STATES ? MIXED_REVIEW : own;
    });
    homeTitle ??= document.title;
    document.title = homeTitle.replace('Arkansas', Core.stateWord('Adjective', state));
    document.getElementById('place-input').placeholder = `Search, such as ${example}`;
    document.getElementById('place-list').setAttribute('aria-label', `${area.ManyListed} and cities`);
  }

  function showStateWords(state, homeState) {
    // Until another state has been shown, the page still says what index.html says.
    if (state !== homeState || homeTitle !== null) writeState(state, homeState);
    document.documentElement.dataset.shownState = state.code; // for layout.css
    delete document.documentElement.dataset.statePending; // set by theme.js
  }

  Object.assign(UI, { showStateWords });
})();
