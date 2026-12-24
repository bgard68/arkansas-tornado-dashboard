// Counties or cities ranked by the tornadoes that hit them.
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});

  const KINDS = {
    county: { field: 'counties', heading: 'County', plural: 'counties' },
    city: { field: 'cities', heading: 'City', plural: 'cities' },
  };

  const numberColumn = (key, label) => ({
    key, label, numeric: true, value: (row) => row[key], content: (row) => Core.formatNumber(row[key]),
  });

  const columnsFor = (heading) => [
    { key: 'label', label: heading, value: ({ label }) => label, content: ({ label }) => Core.shortCountyName(label) },
    numberColumn('count', 'Tornadoes'),
    numberColumn('strong', 'EF2+'),
    numberColumn('deaths', 'Deaths'),
    numberColumn('injuries', 'Injuries'),
  ];

  /** `type` is 'county' or 'city'. */
  function createRanking({ container, type, index, onSelectPlace }) {
    const { field, heading, plural } = KINDS[type];
    const table = UI.createSortableTable({
      caption: `Arkansas ${plural} ranked by tornadoes`,
      columns: columnsFor(heading),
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
