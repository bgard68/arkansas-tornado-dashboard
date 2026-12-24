// The filter row: years, rating, month or season, and reset.
// It reports changes through onChange(patch) and shows whatever state it is given.
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});
  const { el } = UI;

  const option = (value, label) => el('option', { value }, label);

  function fillOptions({ from, to, rating, period }, { startYear, endYear }) {
    for (const select of [from, to]) {
      select.replaceChildren(...Array.from({ length: endYear - startYear + 1 }, (_, i) => option(startYear + i, startYear + i)));
    }
    const strongest = Math.max(...Core.EF_LEVELS);
    rating.replaceChildren(option('any', 'Any or unknown'), ...Core.EF_LEVELS
      .filter((ef) => ef !== Core.UNKNOWN_EF)
      .map((ef) => option(ef, ef === strongest ? Core.efLabel(ef) : `${Core.efLabel(ef)} or stronger`)));
    period.replaceChildren(
      option('all', 'All year'),
      el('optgroup', { label: 'Season' }, Core.SEASONS.map(({ id, label }) => option(id, label))),
      el('optgroup', { label: 'Month' }, Array.from({ length: 12 }, (_, i) => option(i + 1, Core.monthName(i + 1)))),
    );
  }

  /** `controls` holds the four selects and the reset button. */
  function createFilters({ controls, window, onChange, onReset }) {
    const { from, to, rating, period, reset } = controls;
    fillOptions(controls, window);

    // Picking a year past the other end moves the other end along.
    from.addEventListener('change', () => {
      const year = Number(from.value);
      onChange({ fromYear: year, toYear: Math.max(year, Number(to.value)) });
    });
    to.addEventListener('change', () => {
      const year = Number(to.value);
      onChange({ toYear: year, fromYear: Math.min(year, Number(from.value)) });
    });
    rating.addEventListener('change', () => onChange({ minEf: rating.value === 'any' ? null : Number(rating.value) }));
    period.addEventListener('change', () => onChange({ period: period.value }));
    reset.addEventListener('click', onReset);

    return {
      update({ filters }) {
        from.value = String(filters.fromYear);
        to.value = String(filters.toYear);
        rating.value = filters.minEf === null ? 'any' : String(filters.minEf);
        period.value = filters.period;
        reset.classList.toggle('idle', !Core.hasActiveFilters(filters, window));
      },
    };
  }

  Object.assign(UI, { createFilters });
})();
