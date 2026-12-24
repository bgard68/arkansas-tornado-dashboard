// A sortable, paged table whose rows can be activated by mouse or keyboard.
// It knows nothing about tornadoes; ranking.js and tornado-list.js supply the columns.
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});
  const { el, button } = UI;

  const numericClass = ({ numeric }) => (numeric ? 'numeric' : null);

  /**
   * columns: [{ key, label, numeric, value(row), content(row) }]. `value` is what sorting
   * uses; `content` returns the text or node to show. The first column becomes the row's
   * button, and its optional `tags(row)` returns nodes to put after the button.
   */
  function createSortableTable({ caption, columns, initialSort, pageSize, emptyText, onActivate }) {
    let rows = [];
    let selectedId = null;
    let page = 1;
    let sort = initialSort;

    const headers = new Map(columns.map((column) => [column.key, el('th', { scope: 'col', class: numericClass(column) },
      button(column.label, { class: 'sort' }, () => sortBy(column)))]));
    const body = el('tbody');
    const scroller = el('div', { class: 'table-scroll', role: 'region', 'aria-label': caption, tabindex: 0 },
      el('table', {},
        el('caption', { class: 'visually-hidden' }, caption),
        el('thead', {}, el('tr', {}, [...headers.values()])),
        body));
    const status = el('span', { class: 'page-status' });
    const previous = button('Previous', {}, () => showPage(page - 1));
    const next = button('Next', {}, () => showPage(page + 1));
    const pager = el('div', { class: 'pager' }, status, previous, next);

    function sortBy({ key, numeric }) {
      const firstClick = numeric ? 'descending' : 'ascending';
      const flipped = sort.direction === 'ascending' ? 'descending' : 'ascending';
      sort = { key, direction: sort.key === key ? flipped : firstClick };
      showPage(1);
    }

    function rowNode(row) {
      const [first, ...rest] = columns;
      const isSelected = row.id === selectedId;
      const node = el('tr', { class: isSelected ? 'selected' : null },
        el('th', { scope: 'row' },
          el('button', {
            type: 'button', class: 'row-action', 'data-row': row.id, 'aria-current': isSelected ? 'true' : null,
          }, first.content(row)),
          first.tags?.(row) ?? null),
        rest.map((column) => el('td', { class: numericClass(column) }, column.content(row))));
      // The button's click bubbles up to here, so the whole row works for the mouse too.
      node.addEventListener('click', () => onActivate(row));
      return node;
    }

    // Replacing the rows would drop keyboard focus, so give it back to the same row.
    function replaceRows(nodes) {
      const focused = body.contains(document.activeElement) ? document.activeElement.dataset.row : null;
      body.replaceChildren(...nodes);
      if (focused === null) return;
      const same = [...body.querySelectorAll('.row-action')].find(({ dataset }) => dataset.row === focused);
      (same ?? scroller).focus({ preventScroll: true });
    }

    function showPage(wanted) {
      const { value } = columns.find(({ key }) => key === sort.key);
      const view = Core.paginate(Core.sortRows(rows, value, sort.direction), wanted, pageSize);
      page = view.page;
      for (const [key, header] of headers) {
        header.setAttribute('aria-sort', key === sort.key ? sort.direction : 'none');
      }
      replaceRows(view.rows.length > 0 ? view.rows.map(rowNode)
        : [el('tr', {}, el('td', { colspan: columns.length, class: 'empty' }, emptyText))]);
      status.textContent = `${Core.formatNumber(view.first + 1)}-${Core.formatNumber(view.first + view.rows.length)} of ${Core.formatNumber(rows.length)}`;
      previous.disabled = page === 1;
      next.disabled = page === view.pages;
      pager.hidden = view.pages === 1;
    }

    return {
      element: el('div', { class: 'data-table' }, scroller, pager),
      /** The same list again only updates the selected row, so the reader keeps their page. */
      setRows(nextRows, nextSelectedId = null) {
        const wanted = nextRows === rows ? page : 1;
        if (nextRows === rows && nextSelectedId === selectedId) return;
        rows = nextRows;
        selectedId = nextSelectedId;
        showPage(wanted);
      },
    };
  }

  Object.assign(UI, { createSortableTable });
})();
