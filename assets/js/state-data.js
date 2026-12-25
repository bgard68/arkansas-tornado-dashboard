// Gets the data of what the page shows, and checks it before anything is drawn from it.
// Arkansas's file is part of index.html; any other is added as a script, because a page opened
// from a folder may not fetch files.
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});

  const PAINT_PAUSE_MS = 50; // enough for the browser to draw the last message before the page is busy

  const oneProblem = (text) => ({ total: 1, problems: [text] });

  /** The path comes from the fixed list of states, never from the address of the page. */
  function addScript({ code }, onLoad, onMissing) {
    const script = UI.el('script', { src: Core.stateDataPath(code) });
    // The browser fires this right after it has run the script, before it runs another.
    script.addEventListener('load', onLoad);
    script.addEventListener('error', onMissing);
    document.head.append(script);
  }

  /** What is wrong with a state's file, or null when it is sound and about that state. */
  function findFault(data, state) {
    const check = Core.validateData(data);
    if (!check.ok) return check;
    const actual = Core.stateOfData(data);
    return actual === state ? null : oneProblem(`the file is about ${actual.name}`);
  }

  /** Calls `onData(data)` for a sound file, and otherwise `onFault({ file, total, problems })`. */
  function loadOne(state, onData, onFault) {
    const report = (fault) => onFault({ file: Core.stateDataPath(state.code), ...fault });
    function receive() {
      const data = globalThis.TORNADO_DATA;
      const fault = findFault(data, state);
      if (fault === null) onData(data);
      else report(fault);
    }
    if (state === Core.HOME_STATE) {
      receive();
      return;
    }
    globalThis.TORNADO_DATA = null; // Arkansas's data must not be taken for this state's
    addScript(state, receive, () => report(oneProblem('the file could not be loaded')));
  }

  /** Every file has to arrive and be sound. The first that is not ends it: a part is never shown as the whole. */
  function loadAll({ onReady, onFault, onProgress }) {
    const files = new Map();
    let failed = false;

    function fail(fault) {
      if (failed) return;
      failed = true;
      onFault(fault);
    }
    function join() {
      let data;
      try {
        data = Core.joinStates(Core.STATES.map((state) => files.get(state)));
      } catch (error) {
        // joinStates() throws when two files contradict each other. Then no total would be right,
        // so the reader gets the reason in place of the dashboard.
        console.error(error);
        fail({ file: 'one of the seven data files', ...oneProblem(error.message) });
        return;
      }
      onReady(data, files);
    }

    for (const state of Core.STATES) {
      loadOne(state, (data) => {
        globalThis.TORNADO_DATA = null; // must not be taken for the next file's
        if (failed) return;
        files.set(state, data);
        onProgress(files.size, Core.STATES.length);
        if (files.size === Core.STATES.length) setTimeout(join, PAINT_PAUSE_MS);
      }, fail);
    }
  }

  /**
   * Loads what the page shows. Exactly one of these is called: `onReady(data, files)`, at once for
   * Arkansas, or `onFault({ file, total, problems })`. When all states are shown, `files` maps each
   * state to its own data, and `onProgress(loaded, total)` comes before, after each file.
   */
  function loadStateData(state, { onReady, onFault, onProgress }) {
    if (state === Core.ALL_STATES) loadAll({ onReady, onFault, onProgress });
    else loadOne(state, onReady, onFault);
  }

  Object.assign(UI, { loadStateData });
})();
