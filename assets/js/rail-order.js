// The order of the two cards beside the map. In one column, a chosen tornado's details come
// right after the map and the last-night card moves below them. The cards really move, so
// keyboard and reading order match what is seen.
(() => {
  'use strict';
  const UI = (globalThis.TornadoUI ??= {});

  function createRailOrder({ nightCard, sidePanel, isOneColumn }) {
    let hasSelection = false;

    function arrange() {
      const [first, second] = hasSelection && isOneColumn.matches ? [sidePanel, nightCard] : [nightCard, sidePanel];
      if (first.nextElementSibling === second) return;
      const focused = document.activeElement;
      first.after(second);
      focused.focus({ preventScroll: true }); // moving a card drops focus from inside it
    }

    isOneColumn.addEventListener('change', arrange);
    return {
      update({ selected }) {
        hasSelection = selected !== null;
        arrange();
      },
    };
  }

  Object.assign(UI, { createRailOrder });
})();
