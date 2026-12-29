// The Roads switch under the legend, with the key to the lines and the notes beside it:
// which roads show at this zoom, that paths are approximate, or a file that could not be used.
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});
  const { el } = UI;

  /** A short piece of road as thick as the map draws it, never too thin to see, and its name. */
  function keyEntry({ text, height, interstate }) {
    const sample = el('span', { class: `sample road-sample${interstate ? ' interstate' : ''}`, 'aria-hidden': 'true' });
    sample.style.height = `${height}px`;
    return el('li', {}, sample, text);
  }

  /**
   * `onToggle(on)` runs when the reader uses the switch. `announce(text)` tells screen readers
   * what is new in the notes. The page turns it on when it opens, with turnOn(): the choice is not kept.
   */
  function createRoadsControl({ container, onToggle, announce }) {
    // autocomplete="off" keeps a browser from putting back an earlier choice after a reload.
    const box = el('input', { type: 'checkbox', id: 'roads-switch', autocomplete: 'off', 'aria-describedby': 'roads-failure roads-note' });
    const key = el('ul', { class: 'legend roads-key' });
    const failure = el('p', { id: 'roads-failure', class: 'roads-failure' });
    const note = el('p', { id: 'roads-note', class: 'note' });
    let said = { failure: '', hint: '' };
    box.checked = false;
    key.hidden = true;
    box.addEventListener('change', () => onToggle(box.checked));
    container.replaceChildren(el('label', { class: 'roads-switch' }, box, 'Roads'), el('div', { class: 'roads-words' }, key, failure, note));

    return {
      /** As if the reader had ticked the box. */
      turnOn() {
        box.checked = true;
        onToggle(true);
      },
      /** `status` comes from map-all-roads.js. A file's own text never gets here, only names of states and counties. */
      show(status) {
        const entries = Core.roadsKey(status.kinds, Core.zoomTier(status.zoom), status.zoom);
        key.replaceChildren(...entries.map(keyEntry));
        key.hidden = entries.length === 0;
        const notes = Core.roadsNotes(status);
        // A failure is said once, not again each time the zoom changes the hint beside it.
        const news = ['failure', 'hint'].filter((part) => notes[part] !== said[part]).map((part) => notes[part]);
        if (news.length === 0) return;
        said = notes;
        failure.textContent = notes.failure;
        note.textContent = notes.hint;
        if (news.some(Boolean)) announce(news.filter(Boolean).join(' '));
      },
    };
  }

  Object.assign(UI, { createRoadsControl });
})();
