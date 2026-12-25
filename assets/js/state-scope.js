// What the page is about: one state or all of them, with the data and place names that go with it.
// Pure code, no DOM. On the page with all states a state's figures come from its own file, so they
// are those of its own page. Joined records would not do: they count harm across the border.
(() => {
  'use strict';
  const Core = (globalThis.TornadoCore ??= {});

  function buildScope(state, data) {
    const byId = new Map(data.tornadoes.map((tornado) => [tornado.id, tornado]));
    return {
      state,
      data,
      index: Core.buildPlaceIndex(data),
      preliminaryYears: Core.preliminaryYears(data.tornadoes),
      /** This state's record of a tornado, or null when it has none. */
      recordOf: (tornado) => byId.get(tornado?.id) ?? null,
    };
  }

  /**
   * `data` is about the shown state; `files` maps each state to its own data where the page has
   * them. Returns open(state), the only way to change what the page is about after its start.
   */
  function createScopes(data, files = new Map()) {
    const dataOf = new Map([...files, [Core.shownState(), data]]);
    const scopes = new Map();
    return function open(state) {
      Core.showState(state.code); // first, because names and shares are worked out for the shown state
      if (!scopes.has(state)) scopes.set(state, buildScope(state, dataOf.get(state)));
      return scopes.get(state);
    };
  }

  Object.assign(Core, { createScopes });
})();
