// The list of tornadoes that match the filters.
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});

  const hasNote = ({ notes = [], locationConflict = false }) => notes.length > 0 || locationConflict;

  function columnsFor(index) {
    const names = (ids) => Core.joinLabels(index.labels(ids));
    const countyNames = ({ counties }) => Core.joinLabels(index.labels(counties).map(Core.shortCountyName));
    // A size of zero or null was never recorded, so those rows sort last.
    const sizeColumn = (key, label, format) => ({
      key, label, numeric: true, value: (tornado) => tornado[key] || null, content: (tornado) => format(tornado[key]),
    });
    const casualtyColumn = (key, label) => {
      const count = (tornado) => Core.inState(tornado)[key];
      return { key, label, numeric: true, value: count, content: (tornado) => Core.formatNumber(count(tornado)) };
    };
    return [
      {
        key: 'date',
        label: 'Date',
        value: Core.momentKey,
        content: ({ date }) => Core.formatDate(date),
        tags: (tornado) => [tornado.prelim ? UI.tag('Preliminary') : null, hasNote(tornado) ? UI.tag('Note') : null],
      },
      { key: 'ef', label: 'Rating', value: ({ ef }) => (ef === Core.UNKNOWN_EF ? null : ef), content: UI.ratingMark },
      casualtyColumn('fat', 'Deaths'),
      { key: 'counties', label: Core.shownState().area.Many, value: (tornado) => countyNames(tornado) || null, content: countyNames },
      casualtyColumn('inj', 'Injuries'),
      {
        key: 'cities',
        label: 'Cities listed',
        value: ({ cities }) => names(cities) || null,
        content: ({ cities, locationConflict }) => (locationConflict ? 'Not determined' : names(cities)),
      },
      sizeColumn('lenMi', 'Length', Core.formatLength),
      sizeColumn('widYd', 'Width', Core.formatWidth),
      { key: 'time', label: 'Time', numeric: true, value: ({ time }) => time, content: ({ time }) => Core.formatTime(time) },
    ];
  }

  function createTornadoList({ container, index, onChooseTornado }) {
    const table = UI.createSortableTable({
      caption: 'Tornadoes that match the filters',
      columns: columnsFor(index),
      initialSort: { key: 'date', direction: 'descending' },
      pageSize: 15,
      emptyText: 'No tornadoes match these filters.',
      onActivate: onChooseTornado,
    });
    container.replaceChildren(table.element);
    return { update: ({ tornadoes, selected }) => table.setRows(tornadoes, selected?.id ?? null) };
  }

  Object.assign(UI, { createTornadoList });
})();
