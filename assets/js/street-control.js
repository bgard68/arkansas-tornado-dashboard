// The Street map switch, after the Roads switch in the same bar, and the words beside it: who
// is asked for the pictures, and what a path over a street does not say. The box is ticked by
// the reader alone: nothing in the page address, in storage or in a data file is looked at.
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});
  const { el } = UI;

  const SPOKEN = ['failure', 'source', 'roads', 'caution']; // the parts of Core.streetMapNotes(), in reading order

  /**
   * Joins the bar that roads-control.js has made in `container`: the box goes after the Roads
   * switch, the notes after the Roads notes. `onToggle(on)` runs when the reader uses the
   * switch, and with `false` when the page itself takes the street map away. `announce(text)`
   * tells screen readers what is new in the notes. Off on every visit: the choice is not kept.
   */
  function createStreetControl({ container, onToggle, announce }) {
    // autocomplete="off" keeps a browser from ticking the box again after a reload.
    const box = el('input', { type: 'checkbox', id: 'street-switch', autocomplete: 'off', 'aria-describedby': 'street-failure street-note' });
    const failure = el('p', { id: 'street-failure', class: 'roads-failure' });
    const note = el('p', { id: 'street-note', class: 'note' });
    let street = { on: false, failed: false, zoom: 0 }; // what the map last said
    let roadsTicked = false;
    let said = Core.streetMapNotes({ ...street, roadsTicked });
    box.checked = false;
    box.addEventListener('change', () => onToggle(box.checked));
    const [roadsSwitch, words] = container.children;
    container.replaceChildren(roadsSwitch, el('label', { class: 'roads-switch street-switch' }, box, 'Street map'), words);
    words.append(failure, note);

    function write() {
      const notes = Core.streetMapNotes({ ...street, roadsTicked });
      // Each part is said once, when it appears: not again each time another part changes.
      const news = SPOKEN.filter((part) => notes[part] !== said[part]).map((part) => notes[part]).filter(Boolean);
      said = notes;
      failure.textContent = notes.failure;
      note.textContent = [notes.source, notes.roads, notes.caution].filter(Boolean).join(' ');
      if (news.length > 0) announce(news.join(' '));
    }

    return {
      /** `status` is { on, failed, zoom } from map.js. The box follows it: when the pictures do not come, it unticks itself. */
      show(status) {
        street = status;
        box.checked = status.on;
        write();
      },
      /** Whether the Roads box is ticked: its lines give way to the street map, and the notes say so. */
      setRoadsTicked(on) {
        roadsTicked = on;
        write();
      },
      /**
       * For the browser's `pageshow`. A browser may tick the box by itself when a page is shown
       * again: the box goes back to what the reader did on this page. When the whole page comes
       * back from the browser's store (`restored`), the street map goes off as well.
       */
      pageShown(restored) {
        if (restored && street.on) onToggle(false);
        box.checked = street.on && !restored;
      },
    };
  }

  Object.assign(UI, { createStreetControl });
})();
