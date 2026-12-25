// Gets the data file of the state the page shows. Arkansas's is part of index.html; any other
// is added as a script, because a page opened from a folder may not fetch files.
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});

  /**
   * Calls `onReady(data)`, at once for Arkansas. `onMissing()` means that the file did not load.
   * The path comes from the fixed list of states, never from the address of the page.
   */
  function loadStateData(code, { onReady, onMissing }) {
    if (code === Core.HOME_STATE.code) {
      onReady(globalThis.TORNADO_DATA);
      return;
    }
    // Arkansas's data must not be taken for this state's if the file turns out to be empty.
    globalThis.TORNADO_DATA = null;
    const script = UI.el('script', { src: Core.stateDataPath(code) });
    script.addEventListener('load', () => onReady(globalThis.TORNADO_DATA));
    script.addEventListener('error', onMissing);
    document.head.append(script);
  }

  Object.assign(UI, { loadStateData });
})();
