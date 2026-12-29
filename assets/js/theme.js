// Light or dark colors. Loaded in <head>, so that a saved choice applies before the page is
// drawn; for the same reason it marks a page that asks for a state. The colors live in
// tokens.css; the canvas map cannot use CSS variables, so readPalette() hands it the values.
(() => {
  'use strict';
  const UI = (globalThis.TornadoUI ??= {});
  const root = document.documentElement;

  const STORAGE_KEY = 'arkansas-tornado-theme';
  const CHOICES = ['light', 'dark'];
  const [DEFAULT_CHOICE] = CHOICES;

  function loadChoice() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return CHOICES.includes(saved) ? saved : DEFAULT_CHOICE;
    } catch (error) {
      // Reading localStorage throws a SecurityError when the browser blocks site data, which
      // some do for file:// pages. The page works without it, so use the default look.
      console.info('The saved colors are unavailable, using the default', error.name);
      return DEFAULT_CHOICE;
    }
  }

  function saveChoice(choice) {
    try {
      localStorage.setItem(STORAGE_KEY, choice);
    } catch (error) {
      // Throws when site data is blocked or full. The choice still applies to this visit;
      // it is only not remembered, which is not worth interrupting the reader for.
      console.info('The choice of colors was not saved', error.name);
    }
  }

  const apply = (choice) => { root.dataset.theme = choice; };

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
      interstate: read('--map-interstate'),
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

  /** Wires the Colors menu; `onChange` runs after the colors have changed. */
  function initTheme(select, onChange) {
    select.value = loadChoice();
    select.addEventListener('change', () => {
      const choice = CHOICES.includes(select.value) ? select.value : DEFAULT_CHOICE;
      saveChoice(choice);
      apply(choice);
      onChange();
    });
  }

  apply(loadChoice());
  // index.html is written for Arkansas. When the address asks for a state, layout.css keeps the
  // heading and the dashboard unseen until state-words.js has put in the right names.
  if (/[?&]state=/i.test(location.search)) root.dataset.statePending = 'true';
  Object.assign(UI, { readPalette, initTheme });
})();
