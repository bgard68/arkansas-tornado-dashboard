// Roads on the map: which kinds show at a zoom level, how thick they are, and the words beside
// the Roads switch. Pure code, no DOM. The map and the switch share it.
(() => {
  'use strict';
  const Core = (globalThis.TornadoCore ??= {});

  // Width in pixels by the zoom tier of path-width.js: [interstate or U.S. highway, other road].
  // Always thinner than the thinnest tornado path of that tier, so a road is never taken for a
  // path. A small screen opens in the first tier, so its main roads are as wide as that allows.
  const WIDTHS = [[0.7, 0.25], [1.2, 0.75], [1.75, 1], [2.5, 1.25]];
  const DEFAULT_TIER = 1;
  const THINNEST_SAMPLE = 1; // pixels: a thinner piece of road in the key cannot be seen
  // More states than this are counted, not named, so that a note stays one line beside the map:
  // the room for the notes is fixed there, and a longer one would push the map about.
  const MOST_NAMED = { loading: 3, failed: 1 };

  // The map's zoom is a count of steps of 0.1 as the computer works it out: 6.6 arrives as
  // 6.6000000000000005 and 11.1 as 11.100000000000001. A limit must not hang on that last digit.
  const steady = (zoom) => Math.round(zoom * 100) / 100;

  /** 'far' when the map is too far out for any road, 'close' when it is too close, else 'shown'. */
  function roadsRange(zoom) {
    const first = Math.min(...Core.ROAD_CLASSES.map(({ fromZoom }) => fromZoom));
    if (steady(zoom) > Core.ROADS_MAX_ZOOM) return 'close';
    return steady(zoom) < first ? 'far' : 'shown';
  }

  /** The kinds of road drawn at this zoom level. None closer than ROADS_MAX_ZOOM. */
  const roadClassesAt = (zoom) => (roadsRange(zoom) === 'shown'
    ? Core.ROAD_CLASSES.filter(({ fromZoom }) => steady(zoom) >= fromZoom) : []);

  const isInterstate = ({ id }) => id === 1;
  const roadWidth = (major, tier = DEFAULT_TIER) => WIDTHS[tier][major ? 0 : 1];

  const listed = (names) => (names.length < 3
    ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
  const statesNamed = (names, most) => (names.length > most ? `${names.length} states` : listed(names));

  // A kind's name as it stands inside a sentence about many: 'interstates', 'state highways'.
  // 'U.S. highway' keeps its capitals.
  const many = ({ name }) => `${/^[A-Z][a-z]/.test(name) ? name[0].toLowerCase() + name.slice(1) : name}s`;
  /** These kinds of road in words that can start a sentence: 'Interstates and U.S. highways'. */
  function roadNames(kinds) {
    const text = listed(kinds.map(many));
    return text[0].toUpperCase() + text.slice(1);
  }

  /**
   * The key beside the switch: one entry for each look among `kinds`, the kinds on the map now.
   * Interstates have a color of their own, the rest differ by width. Each is { text, height,
   * interstate }, the height of its sample in pixels. `zoom` is the map's: closer than
   * ROADS_MAX_ZOOM the lines are those of local-roads.js.
   */
  function roadsKey(kinds, tier, zoom = 0) {
    const looks = [
      { major: true, interstate: true, drawn: kinds.filter(isInterstate) },
      { major: true, interstate: false, drawn: kinds.filter((kind) => kind.major && !isInterstate(kind)) },
      { major: false, interstate: false, drawn: kinds.filter((kind) => !kind.major && kind !== Core.LOCAL_ROAD) },
      { major: false, interstate: false, drawn: kinds.filter((kind) => kind === Core.LOCAL_ROAD) },
    ];
    const isLocal = (kind) => kind === Core.LOCAL_ROAD || roadsRange(zoom) === 'close';
    return looks.filter(({ drawn }) => drawn.length > 0).map(({ major, interstate, drawn }) => ({
      text: roadNames(drawn), height: Math.max(THINNEST_SAMPLE, isLocal(drawn[0]) ? Core.localRoadWidth(drawn[0], zoom) : roadWidth(major, tier)), interstate,
    }));
  }

  const CAUTION = 'Paths are approximate: do not read them to the street.';

  function hintFor(zoom, loading, local) {
    const range = roadsRange(zoom);
    if (range === 'far') return 'Zoom in to see roads.';
    if (range === 'close' && !local.inView) return 'Roads are hidden this close: paths are not exact to the street.';
    if (range === 'close') return `${local.loading.length > 0 ? 'Loading local roads. ' : ''}${local.isBesideOthers ? 'Only Arkansas has roads this close. ' : ''}${CAUTION}`;
    if (loading.length > 0) return `Loading roads for ${statesNamed(loading, MOST_NAMED.loading)}.`;
    const kinds = roadClassesAt(zoom);
    return [
      kinds.length < Core.ROAD_CLASSES.length ? `${roadNames(kinds)} only at this zoom. Zoom in for more roads.` : '',
      steady(zoom) >= Core.ROADS_CAUTION_ZOOM ? CAUTION : '',
    ].filter(Boolean).join(' ');
  }

  const NO_LOCAL = { inView: false, loading: [], failed: [], isBesideOthers: false };
  /**
   * What to say beside the switch: `failure` for files that could not be used, `hint` for what
   * the zoom does to the roads. Each is '' when there is nothing to say, and both when the switch
   * is off. `zoom` is the map's; `loading` and `failed` are names of states. `local` is about
   * the counties whose own roads the zoom and view ask for: whether there are any, and the names
   * of those still loading and of those that failed. `isBesideOthers` is set when a state without
   * such roads is in view too: its side of the border is empty this close.
   */
  function roadsNotes({ on, zoom, loading, failed, local = NO_LOCAL }) {
    if (!on) return { failure: '', hint: '' };
    let lost = '';
    if (local.failed.length > 0) lost = `Local roads for ${local.failed.length > 1 ? `${local.failed.length} counties` : local.failed[0]}`;
    if (failed.length > 0) lost = `Roads for ${statesNamed(failed, MOST_NAMED.failed)}`;
    return {
      failure: lost === '' ? '' : `${lost} could not be loaded. Switch Roads off and on to try again.`,
      hint: hintFor(zoom, loading, local),
    };
  }

  const STREET_CAUTION_ZOOM = 11; // from here on single streets can be made out
  /**
   * What to say beside the Street map switch, each '' when there is nothing to say: `failure`
   * when its pictures did not come, `source` for who is asked for them, `roads` when the Roads
   * box is ticked and its lines give way, and `caution` once streets can be made out.
   */
  function streetMapNotes({ on, failed, zoom, roadsTicked }) {
    return {
      failure: failed ? 'The street map could not be loaded.' : '',
      source: on ? 'Street map loads images from OpenStreetMap, which sees your internet address and the area you view.' : '',
      roads: on && roadsTicked ? 'The street map has its own roads, so those of the Roads box are not drawn.' : '',
      caution: on && steady(zoom) >= STREET_CAUTION_ZOOM
        ? 'Paths are approximate. A line over a street or building does not mean it was hit.' : '',
    };
  }

  Object.assign(Core, { steadyZoom: steady, roadsRange, roadClassesAt, isInterstate, roadWidth, roadsKey, roadsNotes, streetMapNotes });
})();
