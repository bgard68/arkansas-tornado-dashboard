// What the page says in place of the dashboard: that the data is loading, that it takes long, or
// that it could not be loaded. The words of a failure are written here and not in index.html,
// where a tool that runs no scripts would take them for a real one.
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});

  // Long enough that a normal visit never gets to see it. A slow file is not a failed one: it may
  // still arrive, and then the page opens as usual.
  const SLOW_AFTER_MS = 10_000;
  const SLOW_NOTE = 'This is taking longer than usual. You can keep waiting, or reload the page.';

  const byId = (id) => document.getElementById(id);

  function createLoadingMessages() {
    const line = byId('state-loading');
    let message = '';
    let isSlow = false;
    let timer = null;

    const write = () => { line.textContent = isSlow ? `${message}. ${SLOW_NOTE}` : message; };
    function stopWaiting() {
      clearTimeout(timer);
      isSlow = false;
    }
    function showOnly(id) {
      for (const each of ['state-loading', 'data-error', 'dashboard']) byId(each).hidden = each !== id;
    }

    function start() {
      message = `Loading ${Core.stateWord('adjective')} tornadoes`;
      write();
      showOnly('state-loading');
      timer = setTimeout(() => {
        isSlow = true;
        write();
      }, SLOW_AFTER_MS);
    }

    /** For the page with all states, after each of its files. */
    function progress(loaded, total) {
      const isLast = loaded === total;
      if (isLast) stopWaiting(); // from here on nothing is awaited, only drawn
      message = isLast ? 'Drawing the map of all states' : `Loading all states: ${loaded} of ${total} files`;
      write();
    }

    function finish() {
      stopWaiting();
      showOnly('dashboard');
    }

    function fail({ file, problems }) {
      stopWaiting();
      const fileName = byId('data-error-file');
      const list = byId('data-error-list');
      fileName.textContent = file;
      list.replaceChildren(...problems.map((text) => UI.el('li', {}, text)));
      byId('data-error').replaceChildren(
        UI.el('h2', {}, `The ${Core.stateWord('adjective')} tornado data could not be loaded`),
        UI.el('p', {}, 'Missing or damaged: ', fileName, '. Nothing is shown rather than something wrong. Problems found:'),
        list,
      );
      showOnly('data-error'); // last, because a screen reader reads it out when it appears
    }

    return { start, progress, finish, fail };
  }

  Object.assign(UI, { createLoadingMessages });
})();
