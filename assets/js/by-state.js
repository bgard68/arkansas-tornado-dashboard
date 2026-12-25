// Wording for what is not the same in every state's file, such as when it was made.
// Pure code, no DOM.
(() => {
  'use strict';
  const Core = (globalThis.TornadoCore ??= {});

  const listFormat = new Intl.ListFormat('en-US');

  /** Puts the parts together that `textOf` describes in the same words, in the order they come. */
  function groupParts(parts, textOf) {
    const groups = new Map();
    for (const part of parts) {
      const text = textOf(part);
      if (!groups.has(text)) groups.set(text, []);
      groups.get(text).push(part);
    }
    return [...groups].map(([text, members]) => ({ text, parts: members }));
  }

  const stateNames = (parts) => listFormat.format(parts.map(({ state }) => state.name));

  /** One time when all parts have it, otherwise each time with its states: "Dec 23 ... for Arkansas; Dec 25 ...". */
  function describeTimes(parts, field) {
    const groups = groupParts(parts, (part) => Core.formatInstantCst(part[field]));
    if (groups.length === 1) return groups[0].text;
    return groups.map(({ text, parts: members }) => `${text} for ${stateNames(members)}`).join('; ');
  }

  Object.assign(Core, { groupParts, stateNames, describeTimes });
})();
