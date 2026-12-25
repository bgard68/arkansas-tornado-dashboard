// Ordering and paging of table rows. Pure code, no DOM.
(() => {
  'use strict';
  const Core = (globalThis.TornadoCore ??= {});

  // One for all rows: making it anew for each comparison takes most of the time with thousands.
  const textOrder = new Intl.Collator('en', { numeric: true });

  function compareValues(a, b) {
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    return textOrder.compare(String(a), String(b));
  }

  /** Returns a new array. Rows without a value (null) stay last in both directions. */
  function sortRows(rows, valueOf, direction) {
    const sign = direction === 'descending' ? -1 : 1;
    return [...rows].sort((rowA, rowB) => {
      const a = valueOf(rowA);
      const b = valueOf(rowB);
      if (a === null || b === null) return Number(a === null) - Number(b === null);
      return sign * compareValues(a, b);
    });
  }

  /** `page` is clamped to the pages that exist; pages count from 1. */
  function paginate(rows, page, pageSize) {
    const pages = Math.max(1, Math.ceil(rows.length / pageSize));
    const current = Math.min(Math.max(1, page), pages);
    const first = (current - 1) * pageSize;
    return { rows: rows.slice(first, first + pageSize), page: current, pages, first };
  }

  Object.assign(Core, { sortRows, paginate });
})();
