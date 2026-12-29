// Dark, light or automatic colors. Loaded in <head> so a saved choice applies before the
// page is drawn; for the same reason it marks a page that asks for a state. Colors live in
// tokens.css; the canvas map cannot use CSS variables, so readPalette() hands it the values.
(() => {
  'use strict';
  const UI = (globalThis.TornadoUI ??= {});

  const STORAGE_KEY = 'arkansas-tornado-theme';
  const CHOICES = ['dark', 'light', 'auto'];
  const lightQuery = matchMedia('(prefers-color-scheme: light)');
  const root = document.documentElement;

  function loadChoice() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return CHOICES.includes(saved) ? saved : 'dark';
    } catch (error) {
      // Reading localStorage throws a SecurityError when the browser blocks site data, which
      // some do for file:// pages. The page works without it, so use the default look.
      console.info('Saved theme is unavailable, using dark', error.name);
      return 'dark';
    }
  }

  function saveChoice(choice) {
    try {
      localStorage.setItem(STORAGE_KEY, choice);
    } catch (error) {
      // Throws when site data is blocked or full. The choice still applies to this visit;
      // it is only not remembered, which is not worth interrupting the reader for.
      console.info('Theme choice was not saved', error.name);
    }
  }

  function apply(choice) {
    const automatic = lightQuery.matches ? 'light' : 'dark';
    root.dataset.theme = choice === 'auto' ? automatic : choice;
  }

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

  /** Wires the theme menu; `onChange` runs after the colors have changed. */
  function initTheme(select, onChange) {
    select.value = loadChoice();
    const refresh = () => {
      apply(select.value);
      onChange();
    };
    select.addEventListener('change', () => {
      saveChoice(select.value);
      refresh();
    });
    lightQuery.addEventListener('change', refresh);
  }

  apply(loadChoice());
  // index.html is written for Arkansas. When the address asks for a state, layout.css keeps the
  // heading and the dashboard unseen until state-words.js has put in the right names.
  if (/[?&]state=/i.test(location.search)) root.dataset.statePending = 'true';
  Object.assign(UI, { readPalette, initTheme });
})();
