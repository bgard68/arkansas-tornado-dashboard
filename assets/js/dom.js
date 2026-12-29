// Builds DOM nodes. Text always becomes a text node, so data can never turn into markup.
// Also adds a data file to the page, for the tornado loader and the roads loader alike.
(() => {
  'use strict';
  const UI = (globalThis.TornadoUI ??= {});

  const SVG_NS = 'http://www.w3.org/2000/svg';
  // Attributes that could run code or break the style policy are refused outright.
  const FORBIDDEN_ATTRIBUTE = /^(on|style$|srcdoc$)/i;

  function fill(node, attributes, children) {
    for (const [name, value] of Object.entries(attributes)) {
      if (FORBIDDEN_ATTRIBUTE.test(name)) throw new Error(`Attribute not allowed: ${name}`);
      if (value !== null && value !== undefined && value !== false) node.setAttribute(name, value === true ? '' : String(value));
    }
    for (const child of children.flat()) {
      if (child === null || child === undefined) continue;
      node.append(typeof child === 'object' ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  /** el('p', { class: 'note' }, 'text', otherNode) */
  const el = (tag, attributes = {}, ...children) => fill(document.createElement(tag), attributes, children);
  const svg = (tag, attributes = {}, ...children) => fill(document.createElementNS(SVG_NS, tag), attributes, children);

  function button(label, attributes, onClick) {
    const node = el('button', { type: 'button', ...attributes }, label);
    node.addEventListener('click', onClick);
    return node;
  }

  /** A plain table, used as the text version of each chart. */
  const simpleTable = (caption, headings, rows) => el('table', {},
    el('caption', { class: 'visually-hidden' }, caption),
    el('thead', {}, el('tr', {}, headings.map((text) => el('th', { scope: 'col' }, text)))),
    el('tbody', {}, rows.map(([first, ...rest]) => el('tr', {},
      el('th', { scope: 'row' }, first), rest.map((cell) => el('td', {}, cell))))));

  const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  /**
   * Adds a data file to the page as a script, because a page opened from a folder may not fetch
   * files. Callers build `path` from the fixed list of states or from a county's checked Census
   * id, never from the address of the page.
   */
  function addDataScript(path, onLoad, onMissing) {
    const script = el('script', { src: path });
    // The browser fires this right after it has run the script, before it runs another.
    script.addEventListener('load', onLoad);
    script.addEventListener('error', onMissing);
    document.head.append(script);
  }

  /** What a Leaflet map shows now, as [south, west, north, east]. */
  function viewBounds(map) {
    const bounds = map.getBounds();
    return [bounds.getSouth(), bounds.getWest(), bounds.getNorth(), bounds.getEast()];
  }

  Object.assign(UI, { el, svg, button, simpleTable, prefersReducedMotion, addDataScript, viewBounds });
})();
