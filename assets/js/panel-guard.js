// Keeps one failing part from taking down the page: the failure is logged and shown in
// that part's own space, and the others carry on.
(() => {
  'use strict';
  const UI = (globalThis.TornadoUI ??= {});

  function reportFailure(name, container, error) {
    console.error(`${name} failed`, error);
    container.hidden = false;
    container.replaceChildren(UI.el('p', { class: 'panel-error', role: 'alert' },
      `${name} could not be shown. The rest of the page still works.`));
  }

  /**
   * Builds a part with `create()` and returns a function that runs `action(part)` on it.
   * After a failure the part stays in its error state and later actions do nothing.
   * `onFailure()` runs once the failure is shown, for what the page must undo when the part
   * is gone. It is not guarded here: what it does has a guard of its own.
   */
  function guardPanel(name, container, create, onFailure = () => {}) {
    let part = null;
    const attempt = (work) => {
      try {
        work();
      } catch (error) {
        part = null;
        reportFailure(name, container, error);
        onFailure();
      }
    };
    attempt(() => { part = create(); });
    return (action) => {
      if (part !== null) attempt(() => action(part));
    };
  }

  Object.assign(UI, { guardPanel });
})();
