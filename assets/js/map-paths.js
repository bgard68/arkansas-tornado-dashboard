// Tornado paths on the map: drawing, hover, and the selected path's halo.
(() => {
  'use strict';
  const L = globalThis.L;
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});

  const HOLLOW_EXTRA = 3; // an uncertain path is this much wider, to leave room for its core

  const PathLine = L.Polyline.extend({
    _updatePath() {
      // Canvas draws nothing for a line whose ends round to the same pixel, so a short path
      // would vanish when zoomed out. Stretching it by one pixel keeps it visible.
      this._parts = this._parts.map((part) => (
        part.every((point) => point.equals(part[0])) ? [part[0], part[0].add([1, 0])] : part));
      const draw = () => L.Polyline.prototype._updatePath.call(this);
      draw();
      if (!this.options.coreColor) return;
      // A second, thinner stroke in the land color makes the line hollow.
      const { color, weight } = this.options;
      Object.assign(this.options, { color: this.options.coreColor, weight: weight - HOLLOW_EXTRA + 0.5 });
      draw();
      Object.assign(this.options, { color, weight });
    },
  });

  const isDot = (tornado) => tornado.path.length === 1;

  /** Layer options for one stroke; `extra` pixels widen it for casings and halos. */
  function strokeStyle(tornado, { color, tier, extra = 0, coreColor = null }) {
    const width = Core.pathWidth(tornado.ef, tier);
    const hollow = coreColor !== null;
    if (!isDot(tornado)) return { color, coreColor, weight: width + extra + (hollow ? HOLLOW_EXTRA : 0), opacity: 1 };
    const radius = Math.max(1.5, width * 0.9) + extra / 2;
    return hollow
      ? { radius: radius + 2, color, weight: 1.5, stroke: true, fillColor: coreColor, fillOpacity: 1 }
      : { radius, stroke: false, fillColor: color, fillOpacity: 1 };
  }

  const drawStroke = (tornado, options) => (isDot(tornado)
    ? L.circleMarker(tornado.path[0], options)
    : new PathLine(tornado.path, options));

  function createPathLayer({ map, renderer, tornadoes, getPalette, onChoose }) {
    let tier = Core.zoomTier(map.getZoom());

    // The path itself: hollow when its location is unreliable.
    const pathStyle = (tornado, extra = 0) => {
      const palette = getPalette();
      return strokeStyle(tornado, {
        color: palette.ef(tornado.ef), tier, extra, coreColor: tornado.locationConflict ? palette.land : null,
      });
    };

    // Weakest first, so stronger paths end up on top.
    const layers = new Map([...tornadoes].sort((a, b) => a.ef - b.ef).map((tornado) => {
      const layer = drawStroke(tornado, { renderer, ...pathStyle(tornado) });
      layer.tornado = tornado;
      return [tornado.id, layer];
    }));
    const visible = L.featureGroup().addTo(map);
    const hovered = L.layerGroup().addTo(map);
    const halo = L.layerGroup().addTo(map);
    let selected = null;

    /** Redraws a path on top of the others: casings first, then the path. */
    function lift(group, tornado, casings, pathExtra) {
      group.clearLayers();
      if (tornado === null) return;
      const styles = [
        ...casings.map(({ color, extra }) => strokeStyle(tornado, { color, tier, extra })),
        pathStyle(tornado, pathExtra),
      ];
      for (const style of styles) group.addLayer(drawStroke(tornado, { renderer, interactive: false, ...style }));
    }

    const showHovered = (tornado) => lift(hovered, tornado, [{ color: getPalette().land, extra: 5 }], 2);
    const showSelected = () => lift(halo, selected, [
      { color: getPalette().accent, extra: 8 }, { color: getPalette().land, extra: 4 },
    ], 1);

    function restyle() {
      for (const layer of layers.values()) layer.setStyle(pathStyle(layer.tornado));
      showSelected();
    }

    visible.bindTooltip((layer) => UI.tornadoTip(layer.tornado), { sticky: true, className: 'map-tip' });
    // The selected path gets no tip: its details are already in the panel, and a tip would cover it.
    const closeTipOnSelected = ({ layer }) => {
      if (layer.tornado === selected) visible.closeTooltip();
    };
    visible.on('mouseover', closeTipOnSelected);
    visible.on('mouseover', ({ layer }) => showHovered(layer.tornado));
    visible.on('mouseout', () => showHovered(null));
    visible.on('click', ({ layer }) => onChoose(layer.tornado));
    visible.on('click', closeTipOnSelected); // Leaflet also opens the tip on click

    return {
      /** `list` may hold another state's records of the same tornadoes; a click then gives those back. */
      show(list) {
        const wanted = new Map(list.map((tornado) => [tornado.id, tornado]));
        showHovered(null);
        visible.closeTooltip(); // a path that is taken away no longer hears the mouse leave
        visible.clearLayers();
        for (const [id, layer] of layers) {
          if (!wanted.has(id)) continue;
          if (layer.tornado !== wanted.get(id)) {
            layer.tornado = wanted.get(id);
            layer.setStyle(pathStyle(layer.tornado));
          }
          visible.addLayer(layer);
        }
      },
      select(tornado) {
        selected = tornado;
        showSelected();
      },
      setTier(next) {
        tier = next;
        restyle();
      },
      restyle,
    };
  }

  Object.assign(UI, { createPathLayer });
})();
