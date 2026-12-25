// The shown state's part of a tornado that crossed a state line. Pure code, no DOM.
// Top-level figures cover the whole track. The state's own part is stored under its code in
// lower case, such as `ar` or `tx`, or is null when the source gives no split. On the page with
// all states it is `all`, their parts together, which all-states.js works out.
(() => {
  'use strict';
  const Core = (globalThis.TornadoCore ??= {});

  const shareOf = (tornado) => tornado[Core.shareKey(Core.shownState())] ?? null;

  /** The figures to count for the state. Every death and injury total goes through here. */
  const inState = (tornado) => shareOf(tornado) ?? tornado;

  /** True when only whole-track figures exist, so totals may include another state. */
  const lacksStateSplit = (tornado) => tornado.multiState && shareOf(tornado) === null;

  /** One figure as text, naming both parts only when they differ. Without a split it is the whole track's. */
  function describeShare(tornado, field, format) {
    const whole = format(tornado[field]);
    const part = format(inState(tornado)[field]);
    return part === whole ? whole : `${part} in ${Core.shownState().name}, ${whole} on the whole track`;
  }

  /** What a source without shares fails to give: "Texas split". */
  const splitName = () => (Core.showsAllStates() ? 'split by state' : `${Core.shownState().name} split`);

  Object.assign(Core, { inState, lacksStateSplit, describeShare, splitName });
})();
