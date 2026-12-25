// The two charts: tornadoes per year and per month.
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});
  const { el } = UI;

  const describe = (row, stateName) => [
    Core.plural(row.count, 'tornado', 'tornadoes'),
    `${Core.formatNumber(row.strong)} rated EF2 or stronger`,
    `${Core.plural(row.deaths, 'death')}, ${Core.plural(row.injuries, 'injury', 'injuries')} in ${stateName}`,
  ];

  /**
   * `nameOf` names a row in full; `tickOf(row, every)` gives its axis label or null;
   * `isPartial` says whether its count is not final.
   */
  function chartModel({ label, heading, rows, nameOf, tickOf, isPartial = () => false }) {
    const { name } = Core.shownState();
    const cells = (row) => [row.count, row.strong, row.deaths, row.injuries].map(Core.formatNumber);
    return {
      label,
      rows: rows.map((row) => ({
        value: row.count,
        title: isPartial(row) ? `${nameOf(row)}, preliminary` : nameOf(row),
        lines: describe(row, name),
        tick: (every) => tickOf(row, every),
        partial: isPartial(row),
      })),
      table: UI.simpleTable(label, [heading, 'Tornadoes', 'EF2+', `Deaths in ${name}`, `Injuries in ${name}`],
        rows.map((row) => [isPartial(row) ? `${nameOf(row)}*` : nameOf(row), ...cells(row)])),
    };
  }

  function createYearChart({ container }) {
    const plot = el('div');
    const footnote = el('p', { class: 'note' }, '* Preliminary, and not every source covers the full year.');
    container.replaceChildren(plot, footnote);
    const chart = UI.createBarChart(plot, { labelRoom: 44 });

    // Preliminary years are always labeled; a regular label too close to one is left out.
    function tickOf(year, every, preliminaryYears) {
      if (preliminaryYears.includes(year)) return `${year}*`;
      const crowded = preliminaryYears.some((other) => Math.abs(other - year) < every / 2);
      return year % every === 0 && !crowded ? String(year) : null;
    }

    return {
      update({ tornadoes, filters, preliminaryYears }) {
        const isPartial = ({ year }) => preliminaryYears.includes(year);
        const rows = Core.countByYear(tornadoes, filters.fromYear, filters.toYear);
        footnote.hidden = !rows.some(isPartial);
        chart.update(chartModel({
          label: 'Tornadoes per year',
          heading: 'Year',
          rows,
          nameOf: ({ year }) => String(year),
          tickOf: ({ year }, every) => tickOf(year, every, preliminaryYears),
          isPartial,
        }));
      },
    };
  }

  function createMonthChart(container) {
    const chart = UI.createBarChart(container, { labelRoom: 30 });
    return {
      update: ({ tornadoes }) => chart.update(chartModel({
        label: 'Tornadoes by month',
        heading: 'Month',
        rows: Core.countByMonth(tornadoes),
        nameOf: ({ month }) => Core.monthName(month),
        // Every month is labeled: three letters when there is room, otherwise the initial.
        tickOf: ({ month }, every) => (every === 1 ? Core.shortMonth(month) : Core.shortMonth(month).charAt(0)),
      })),
    };
  }

  Object.assign(UI, { createYearChart, createMonthChart });
})();
