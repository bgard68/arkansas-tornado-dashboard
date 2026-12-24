// How thick a path is drawn, by zoom level and rating. The map, legend and tables share it.
// Pure code, no DOM.
(() => {
  'use strict';
  const Core = (globalThis.TornadoCore ??= {});

  // Widths in pixels, in the order of EF_LEVELS: unknown, EF0, EF1 ... EF5.
  const TIERS = [
    { below: 6.75, widths: [0.75, 0.75, 1, 1.75, 2.75, 4, 5] },
    { below: 8.5, widths: [1.25, 1.25, 1.5, 2.25, 3.25, 4.5, 6] },
    { below: 10.5, widths: [2, 2, 2.25, 3, 4.25, 5.5, 7] },
    { below: Infinity, widths: [3, 3, 3.25, 4, 5.5, 7, 9] },
  ];
  const DEFAULT_TIER = 1;

  const zoomTier = (zoom) => TIERS.findIndex(({ below }) => zoom < below);
  const pathWidth = (ef, tier = DEFAULT_TIER) => TIERS[tier].widths[Core.EF_LEVELS.indexOf(ef)];

  Object.assign(Core, { zoomTier, pathWidth });
})();
