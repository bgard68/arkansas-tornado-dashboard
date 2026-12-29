// The names of states that a map carries, as on a page of an atlas: those around the state it is
// about, or around all of them: there is no room for the names of the seven themselves, which
// their capitals tell apart. Pure code, no DOM.
(() => {
  'use strict';
  const Core = (globalThis.TornadoCore ??= {});

  // Along a border that runs along the edge of the map there is room for one line and no more.
  // Such a name stands this many pixels off its place on the border, at every zoom.
  const OFF_THE_BORDER = 7;
  const ABOVE = -OFF_THE_BORDER;
  const BELOW = OFF_THE_BORDER;

  /** By code of the state the map is about: [name, lat, lon, and the pixels it stands below that place]. */
  const NAMES = {
    ALL: [
      ['New Mexico', 34.3, -105.8], ['Colorado', 38.6, -104.6], ['Kansas', 38.5, -98.4], ['Illinois', 39.9, -87.9],
      ['Kentucky', 37.4, -85.6], ['Georgia', 33, -83.4], ['Alabama', 32.9, -86.8], ['Mexico', 28, -103.6],
    ],
    AR: [
      ['Missouri', 36.5, -92.9, ABOVE], ['Oklahoma', 34.75, -95.4], ['Tennessee', 35.55, -89], ['Mississippi', 33.9, -89.9],
      ['Louisiana', 33.01, -92.4, BELOW], ['Texas', 33.25, -94.85],
    ],
    LA: [['Texas', 31.2, -95.1], ['Arkansas', 33.01, -92.4, ABOVE], ['Mississippi', 32.2, -89.8]],
    MS: [['Louisiana', 31.9, -92.8], ['Arkansas', 34.2, -92.2], ['Alabama', 33, -87], ['Tennessee', 35, -89.2, ABOVE]],
    MO: [
      ['Kansas', 38.5, -96.4], ['Illinois', 39.6, -89.4], ['Iowa', 40.6, -93.4, ABOVE], ['Arkansas', 36.5, -92.3, BELOW],
      ['Oklahoma', 36.2, -96], ['Tennessee', 36.1, -88.3],
    ],
    OK: [['Texas', 34.6, -101.6], ['Kansas', 37, -98.4, ABOVE], ['Arkansas', 35.3, -93.2], ['Missouri', 36.8, -93.2]],
    TN: [
      ['Kentucky', 36.65, -85.6, ABOVE], ['Alabama', 35, -87, BELOW], ['Georgia', 34.98, -84.4, BELOW], ['Mississippi', 35, -89.2, BELOW],
      ['Arkansas', 35.5, -91.3], ['Missouri', 36.35, -91], ['North Carolina', 35.2, -82.2],
    ],
    TX: [['New Mexico', 33.6, -105.8], ['Oklahoma', 35.2, -97.6], ['Arkansas', 34.4, -92.4], ['Louisiana', 31.1, -91.3], ['Mexico', 28, -103.4]],
  };

  /** The names for a map about `state`, one of Core.STATE_CHOICES. Each is { name, position, drop }, `drop` in pixels. */
  const stateNamesOn = ({ code }) => NAMES[code].map(([name, lat, lon, drop = 0]) => ({ name, position: [lat, lon], drop }));

  Object.assign(Core, { stateNamesOn });
})();
