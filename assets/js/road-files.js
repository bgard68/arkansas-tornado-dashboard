// Gets one state's roads file and checks it before anything is drawn from it. It is added as a
// script, like a state's tornado data, because a page opened from a folder may not fetch files.
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});

  /**
   * Calls `onDone(byClass, labels)` with the lines of a sound file by kind of road and its route
   * numbers, or `onDone(null)` when the file is missing or refused. `state` is one of Core.STATES,
   * which also gives the path.
   */
  function loadRoads(state, onDone) {
    const path = Core.roadsPath(state.code);
    function refuse(problem) {
      // Said once per try, for whoever looks after the page. Both texts are the page's own.
      console.warn(`Roads file ${path}: ${problem}`);
      onDone(null);
    }
    function receive() {
      const result = Core.readRoads(globalThis.TORNADO_ROADS ?? null, state);
      globalThis.TORNADO_ROADS = null; // must not be taken for the next file's
      if (result.ok) onDone(result.byClass, result.labels);
      else refuse(result.problem);
    }
    globalThis.TORNADO_ROADS = null; // what an earlier file left must not be taken for this one
    UI.addDataScript(path, receive, () => refuse('the file could not be loaded'));
  }

  Object.assign(UI, { loadRoads });
})();
