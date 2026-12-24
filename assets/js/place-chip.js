// Shows the chosen county or city, with a clear button and, for a city, how close to look.
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});
  const { el, button } = UI;

  const scopeLabel = (scope) => (scope === 'limits' ? 'Listed for the city' : `Within ${scope} miles of the center`);

  function createPlaceChip({ container, onClear, onScopeChange }) {
    const name = el('strong');
    const detail = el('span');
    const clear = button('Clear', { class: 'chip-clear' }, onClear);
    const scope = el('select', {}, Core.CITY_SCOPES.map((value) => el('option', { value }, scopeLabel(value))));
    scope.addEventListener('change', () => (
      onScopeChange(Core.CITY_SCOPES.find((value) => String(value) === scope.value))));
    container.replaceChildren(el('span', { class: 'chip' }, name, detail, clear), scope);

    return {
      update({ place, filters }) {
        container.hidden = place === null;
        if (place === null) return;
        name.textContent = place.label;
        detail.textContent = place.detail;
        clear.setAttribute('aria-label', `Clear ${place.label}`);
        scope.hidden = place.type !== 'city';
        scope.setAttribute('aria-label', `How close to ${place.label}`);
        scope.value = String(filters.cityScope);
      },
    };
  }

  Object.assign(UI, { createPlaceChip });
})();
