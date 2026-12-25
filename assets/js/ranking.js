// Counties or cities ranked by the tornadoes that hit them.
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});

  function describeKind(type) {
    if (type === 'city') return { field: 'cities', heading: 'City', plural: 'cities', shorten: (label) => label };
    const { One, many } = Core.shownState().area;
    return { field: 'counties', heading: One, plural: many, shorten: Core.shortCountyName };
  }

  const numberColumn = (key, label) => ({
    key, label, numeric: true, value: (row) => row[key], content: (row) => Core.formatNumber(row[key]),
  });

  const columnsFor = ({ heading, shorten }) => [
    { key: 'label', label: heading, value: ({ label }) => label, content: ({ label }) => shorten(label) },
    numberColumn('count', 'Tornadoes'),
    numberColumn('strong', 'EF2+'),
    numberColumn('deaths', 'Deaths'),
    numberColumn('injuries', 'Injuries'),
  ];

  /** `type` is 'county' or 'city'. */
  function createRanking({ container, type, index, onSelectPlace }) {
    const kind = describeKind(type);
    const { field, plural } = kind;
    const table = UI.createSortableTable({
      caption: `${Core.stateWord('Adjective')} ${plural} ranked by tornadoes`,
      columns: columnsFor(kind),
      initialSort: { key: 'count', direction: 'descending' },
      pageSize: 12,
      emptyText: `None of the tornadoes shown is recorded in any of the ${plural}.`,
      onActivate: ({ id }) => onSelectPlace({ type, id }),
    });
    container.replaceChildren(table.element);
    return {
      update: ({ tornadoes, filters }) => (
        table.setRows(Core.rankPlaces(tornadoes, field, index), filters.place?.id ?? null)),
    };
  }

  Object.assign(UI, { createRanking });
})();
