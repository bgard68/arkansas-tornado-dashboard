// The Arkansas part of a tornado that crossed a state line. Pure code, no DOM.
// Top-level figures cover the whole track; `ar` holds the Arkansas part, or null when
// the source gives no split.
(() => {
  'use strict';
  const Core = (globalThis.TornadoCore ??= {});

  /** The figures to count for Arkansas. Every death and injury total goes through here. */
  const inArkansas = (tornado) => tornado.ar ?? tornado;

  /** True when only whole-track figures exist, so totals may include another state. */
  const lacksArkansasSplit = (tornado) => tornado.multiState && (tornado.ar ?? null) === null;

  /** One figure as text, naming both parts only when they differ. Without a split it is the whole track's. */
  function describeShare(tornado, field, format) {
    const whole = format(tornado[field]);
    const part = format(inArkansas(tornado)[field]);
    return part === whole ? whole : `${part} in Arkansas, ${whole} on the whole track`;
  }

  Object.assign(Core, { inArkansas, lacksArkansasSplit, describeShare });
})();
