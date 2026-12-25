// The parts that hold one state's records and names, so they are built again when the page
// changes to another. They only listen on nodes of their own, so nothing is left behind.
(() => {
  'use strict';
  const UI = (globalThis.TornadoUI ??= {});

  /**
   * `guard` is app.js's, `scope` comes from state-scope.js. Returns the panels to update:
   * `byFilters` when the filters change, `always` after every change.
   */
  function createScopedPanels({ scope, guard, now, onSelectPlace, onChooseTornado, onCloseTornado, onToggleWarned }) {
    const { data, index } = scope;
    const { tornadoes, lastNight, sources, parts } = data;
    const ranking = (name, id, type) => guard(name, id, (container) => UI.createRanking({ container, type, index, onSelectPlace }));

    guard('The data time', 'freshness', (container) => UI.showFreshness(container, data, now));
    guard('The source list', 'sources', (container) => UI.showSources(container, data, index));
    return {
      byFilters: [
        ranking('The county ranking', 'county-ranking', 'county'),
        ranking('The city ranking', 'city-ranking', 'city'),
      ],
      always: [
        guard('The tornado list', 'tornado-list', (container) => UI.createTornadoList({ container, index, onChooseTornado })),
        guard('The selected tornado', 'selected-tornado', (container) => UI.createSelectedPanel({
          container, index, sources, onClose: onCloseTornado,
        })),
        guard('Last night', 'last-night', (container) => UI.createLastNightPanel({
          container, night: lastNight, parts, tornadoes, index, now, onToggleWarned, onChooseTornado,
        })),
      ],
    };
  }

  Object.assign(UI, { createScopedPanels });
})();
