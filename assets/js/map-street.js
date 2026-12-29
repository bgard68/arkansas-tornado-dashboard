// The street map, to find one's way by: pictures of streets below everything else on the map,
// from the one address in street-map.js. That server is asked for nothing until the reader
// switches the street map on. While its pictures show, the credit their makers ask for stands
// in the corner of the map.
(() => {
  'use strict';
  const L = globalThis.L;
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});

  // Read once, as the page loads, from a list that cannot be changed. No argument, option or
  // global is looked at for an address, so nothing can put another one here.
  const { tiles, maxZoom, referrerPolicy, credit } = Core.STREET_MAP;

  /**
   * The credit is a link with a text in it, built here. Leaflet's own `attribution` option is
   * left unset: Leaflet would write its value into the page as markup.
   */
  const creditLink = () => UI.el('a', { class: 'street-credit', href: credit.href, rel: 'noopener noreferrer', target: '_blank' }, credit.text);

  /**
   * How a picture is let go. Leaflet gives it an empty picture written out as a `data:` address,
   * which the page's policy refuses, with an error in the console for each picture. Here its
   * address is taken away instead, which ends a request still under way just the same. These
   * are Leaflet's own three methods of these names (vendor/leaflet/leaflet-src.js, 1.9.4) with
   * that one change: a picture without an address is one that was let go.
   */
  const LETTING_GO = {
    /** Pictures of another zoom that have not come yet are no longer wanted. */
    _abortLoading() {
      for (const [key, { el, coords }] of Object.entries(this._tiles)) {
        if (coords.z === this._tileZoom || el.complete) continue;
        el.removeAttribute('src');
        el.remove();
        delete this._tiles[key];
        this.fire('tileabort', { tile: el, coords });
      }
    },
    _removeTile(key) {
      this._tiles[key]?.el.removeAttribute('src');
      return L.GridLayer.prototype._removeTile.call(this, key);
    },
    /** What a picture that was let go still says, of coming or of failing, is not heard. */
    _tileReady(coords, error, tile) {
      if (!this._map || (tile && !tile.hasAttribute('src'))) return undefined;
      return L.GridLayer.prototype._tileReady.call(this, coords, error, tile);
    },
  };

  /**
   * `onStatus({ on, failed })` hears each change: `on` says whether the street map shows now,
   * and `failed` that a picture did not come. After that the street map is off, and nothing
   * is asked for again until `show` is next called.
   */
  function createStreetMap({ map, onStatus }) {
    let on = false;
    let failed = false; // until `show` is next called
    let layer = null; // made when first switched on, then kept
    let link = null;

    /** No pane is named, so Leaflet puts the pictures in its tile pane, below everything else. */
    function putOn() {
      layer ??= Object.assign(L.tileLayer(tiles, { maxZoom, referrerPolicy }), LETTING_GO).on('tileerror', fail);
      link ??= creditLink();
      layer.addTo(map);
      map.getContainer().append(link);
    }

    function takeOff() {
      layer?.remove();
      link?.remove();
    }

    /** Every picture that does not come says so. The first switches the street map off, and it is said once. */
    function fail() {
      if (!on) return;
      on = false;
      failed = true;
      takeOff();
      onStatus({ on, failed });
    }

    /**
     * Only `true` switches the street map on; anything else switches it off. Asking twice for
     * the same changes nothing. After a failure the next call counts as a change, whatever it
     * asks for: that is how the reader clears the failure, or tries again.
     */
    function show(next) {
      const wanted = next === true;
      if (wanted === on && !failed) return;
      on = wanted;
      failed = false;
      if (on) putOn();
      else takeOff();
      onStatus({ on, failed });
    }

    return { show };
  }

  Object.assign(UI, { createStreetMap });
})();
