// The page has one look, dark, for every visitor. Its colors live in tokens.css; the canvas map
// cannot use CSS variables, so readPalette() hands it the values. Loaded in <head>, because it
// also marks a page that asks for a state before that page is drawn.
(() => {
  'use strict';
  const UI = (globalThis.TornadoUI ??= {});
  const root = document.documentElement;

  function readPalette() {
    const styles = getComputedStyle(root);
    const read = (name) => styles.getPropertyValue(name).trim();
    const efColors = new Map([-1, 0, 1, 2, 3, 4, 5].map((level) => [level, read(level < 0 ? '--ef-unknown' : `--ef-${level}`)]));
    return {
      ef: (level) => efColors.get(level), // asked for once per path
      surface: read('--surface'),
      land: read('--map-land'),
      border: read('--map-border'),
      stateLine: read('--map-state-line'),
      stateHighlight: read('--map-state-highlight'),
      city: read('--map-city'),
      cityBorder: read('--map-city-border'),
      road: read('--map-road'),
      accent: read('--accent'),
      warned: read('--warned'),
      // The same, for the states beside the one in focus.
      dimmed: {
        land: read('--map-dim-land'),
        border: read('--map-dim-border'),
        stateLine: read('--map-border'),
      },
    };
  }

  // index.html is written for Arkansas. When the address asks for a state, layout.css keeps the
  // heading and the dashboard unseen until state-words.js has put in the right names.
  if (/[?&]state=/i.test(location.search)) root.dataset.statePending = 'true';
  Object.assign(UI, { readPalette });
})();
