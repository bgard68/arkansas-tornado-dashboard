// Loads the page's logic files and the sample data. They are classic scripts that attach
// to globalThis, so importing them in page order is enough.
import '../../../assets/js/core.js';
import '../../../assets/js/states.js';
import '../../../assets/js/validate.js';
import '../../../assets/js/geo.js';
import '../../../assets/js/outline.js';
import '../../../assets/js/places.js';
import '../../../assets/js/state-share.js';
import '../../../assets/js/filtering.js';
import '../../../assets/js/aggregate.js';
import '../../../assets/js/scope-text.js';
import '../../../assets/js/sorting.js';
import '../../../assets/js/path-width.js';
import '../../../assets/js/by-state.js';
import '../../../assets/js/last-night-text.js';
import '../../../assets/js/all-states.js';
import '../../../assets/js/state-scope.js';
import '../../../assets/js/roads.js';
import '../../../assets/js/local-roads.js';
import '../../../assets/js/road-look.js';
import '../../../assets/js/route-numbers.js';
import '../../../assets/js/street-names.js';
import '../../../assets/js/street-map.js';
import '../../../assets/js/neighbors.js';
import '../fixtures/tornado-data.js';

export const Core = globalThis.TornadoCore;

/** Hostile input that the code under test must reject: a link that would run a script. */
export const SCRIPT_URL = ['javascript', 'alert(1)'].join(':');

const sample = globalThis.TORNADO_DATA;

/** A fresh copy each time, so one test cannot change another's data. */
export const sampleData = () => structuredClone(sample);

export const idsOf = (tornadoes) => tornadoes.map(({ id }) => id);
