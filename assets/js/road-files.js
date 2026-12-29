// Gets the roads file of one state or one county and checks it before anything is drawn from it.
// It is added as a script, like a state's tornado data, because a page opened from a folder may
// not fetch files.
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});

  /**
   * Adds the script at `path`, which leaves its data in the global named `slot`. `read(data)`
   * checks it. `onDone(result)` gets what `read` gave, or null when the file is missing or refused.
   */
  function loadFile({ path, slot, read, onDone }) {
    function refuse(problem) {
      // Said once per try, for whoever looks after the page. Both texts are the page's own.
      console.warn(`Roads file ${path}: ${problem}`);
      onDone(null);
    }
    function receive() {
      const result = read(globalThis[slot] ?? null);
      globalThis[slot] = null; // must not be taken for the next file's
      if (result.ok) onDone(result);
      else refuse(result.problem);
    }
    globalThis[slot] = null; // what an earlier file left must not be taken for this one
    UI.addDataScript(path, receive, () => refuse('the file could not be loaded'));
  }

  /**
   * Calls `onDone(byClass, labels)` with the lines of a sound file by kind of road and its route
   * numbers, or `onDone(null)` when the file is missing or refused. `state` is one of Core.STATES,
   * which also gives the path.
   */
  function loadRoads(state, onDone) {
    loadFile({
      path: Core.roadsPath(state.code), slot: 'TORNADO_ROADS', read: (data) => Core.readRoads(data, state),
      onDone: (result) => (result === null ? onDone(null) : onDone(result.byClass, result.labels)),
    });
  }

  /** The same for every road of one county, by its Census id, which also gives the path: `onDone(byClass)`. */
  function loadCountyRoads(countyId, onDone) {
    loadFile({
      path: Core.localRoadsPath(countyId), slot: 'TORNADO_LOCAL_ROADS', read: (data) => Core.readLocalRoads(data, countyId),
      onDone: (result) => onDone(result === null ? null : result.byClass),
    });
  }

  Object.assign(UI, { loadRoads, loadCountyRoads });
})();
