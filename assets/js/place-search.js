// The county and city search box: an ARIA combobox with a list of matches.
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});
  const { el } = UI;

  function noMatchText() {
    const { name, area } = Core.shownState();
    return `No ${Core.showsAllStates() ? '' : `${name} `}${area.oneListed} or city matches`;
  }

  /** `input` is the combobox, `list` its listbox; `search(text)` returns place entries. Returns a way to close the list. */
  function initPlaceSearch({ input, list, search, onSelectPlace }) {
    let matches = [];
    let active = -1;

    function setActive(position) {
      active = position;
      [...list.children].forEach((option, i) => option.setAttribute('aria-selected', String(i === active)));
      if (active < 0) {
        input.removeAttribute('aria-activedescendant');
        return;
      }
      input.setAttribute('aria-activedescendant', list.children[active].id);
      list.children[active].scrollIntoView({ block: 'nearest' });
    }

    function close() {
      list.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      setActive(-1);
    }

    function choose(entry) {
      input.value = '';
      close();
      onSelectPlace({ type: entry.type, id: entry.id });
    }

    function optionNode(entry, i) {
      const option = el('li', { role: 'option', id: `place-option-${i}` },
        el('span', { class: 'option-name' }, entry.label), el('span', { class: 'option-detail' }, entry.detail));
      option.addEventListener('click', () => choose(entry));
      return option;
    }

    function open() {
      matches = search(input.value);
      list.replaceChildren(...(matches.length > 0 ? matches.map(optionNode)
        : [el('li', { class: 'no-match', role: 'option', 'aria-disabled': 'true' }, noMatchText())]));
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      setActive(input.value.trim() !== '' && matches.length > 0 ? 0 : -1);
    }

    function step(by) {
      if (list.hidden) {
        open();
        if (active >= 0) return; // opening already marked the best match
      }
      if (matches.length === 0) return;
      const from = active < 0 && by < 0 ? 0 : active;
      setActive((from + by + matches.length) % matches.length);
    }

    const keys = {
      ArrowDown: () => step(1),
      ArrowUp: () => step(-1),
      Enter: () => { if (!list.hidden && active >= 0) choose(matches[active]); },
      Escape: () => { if (list.hidden) input.value = ''; else close(); },
    };

    // Pressing on the list would blur the input and close the list before the click lands.
    list.addEventListener('pointerdown', (event) => event.preventDefault());
    input.addEventListener('input', open);
    input.addEventListener('click', open);
    input.addEventListener('blur', close);
    input.addEventListener('keydown', (event) => {
      if (!Object.hasOwn(keys, event.key)) return;
      if (event.key === 'Escape' && list.hidden && input.value === '') return; // nothing to close here
      event.preventDefault();
      keys[event.key]();
    });
    return { close };
  }

  Object.assign(UI, { initPlaceSearch });
})();
