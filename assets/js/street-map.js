// The street map under the tornado paths: where its pictures come from, and on which pages
// they may be asked for. Pure code, no DOM. The pictures come from the one address below and
// from nowhere else: nothing here takes an address from the page, its storage, a data file or
// a caller.
(() => {
  'use strict';
  const Core = (globalThis.TornadoCore ??= {});

  /** Frozen through and through: neither the list nor its credit can be changed. */
  const STREET_MAP = Object.freeze({
    /** One picture for each square of the map: {z} is the zoom, {x} and {y} name the square. */
    tiles: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    maxZoom: 17,
    /** What asking for a picture tells the server: the site the page is on, never the page or what was searched. */
    referrerPolicy: 'strict-origin',
    /** The words the makers of the map ask for, and where they lead. */
    credit: Object.freeze({ text: '\u00A9 OpenStreetMap contributors', href: 'https://www.openstreetmap.org/copyright' }),
  });

  /**
   * Whether a page whose address starts with `protocol` ('https:' and the like) may show the
   * street map. A page opened from a folder tells the server nothing about itself, and is
   * then sent a picture that says "Access blocked" for every square.
   */
  const streetMapAvailable = (protocol) => protocol === 'https:' || protocol === 'http:';

  // Unlike the rest of TornadoCore this one cannot be written again: no later script can put
  // another list, with another address, in its place.
  Object.defineProperty(Core, 'STREET_MAP', { value: STREET_MAP, enumerable: true });
  Object.assign(Core, { streetMapAvailable });
})();
