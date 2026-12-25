// The outline of a state, worked out from its counties: neighbors share their border point by
// point, so an edge that only one county has lies on the outside. Pure code, no DOM.
(() => {
  'use strict';
  const Core = (globalThis.TornadoCore ??= {});

  const MAX_POINTS = 2 ** 26; // two point numbers below this fit in one exact number

  /** The edges that belong to one ring alone, as pairs of point numbers, and the point behind each number. */
  function outerEdges(rings) {
    const numbers = new Map(); // by latitude, then longitude: a text of both as the key takes twice as long
    const points = [];
    function numberOf(point) {
      const [lat, lon] = point;
      if (!numbers.has(lat)) numbers.set(lat, new Map());
      const onLatitude = numbers.get(lat);
      if (!onLatitude.has(lon)) onLatitude.set(lon, points.push(point) - 1);
      return onLatitude.get(lon);
    }
    const edges = new Set();
    for (const ring of rings) {
      let from = numberOf(ring[0]);
      for (let at = 1; at < ring.length; at += 1) {
        const to = numberOf(ring[at]);
        const edge = Math.min(from, to) * MAX_POINTS + Math.max(from, to);
        // The second ring with this edge takes it away again.
        if (from !== to && !edges.delete(edge)) edges.add(edge);
        from = to;
      }
    }
    return { points, edges: [...edges].map((edge) => [Math.floor(edge / MAX_POINTS), edge % MAX_POINTS]) };
  }

  /** The outer lines around `polygons`, each a closed list of [lat, lon]. */
  function outlineOf(polygons) {
    const { points, edges } = outerEdges(polygons.flat());
    const joined = new Map(edges.flat().map((number) => [number, new Set()]));
    for (const [a, b] of edges) {
      joined.get(a).add(b);
      joined.get(b).add(a);
    }
    const lines = [];
    for (const [start, next] of joined) {
      while (next.size > 0) {
        const line = [points[start]];
        let from = start;
        while (joined.get(from).size > 0) {
          const [to] = joined.get(from);
          joined.get(from).delete(to);
          joined.get(to).delete(from);
          line.push(points[to]);
          from = to;
        }
        lines.push(line);
      }
    }
    return lines;
  }

  Object.assign(Core, { outlineOf });
})();
