// "About the data" names forecast offices the way the last-night card does.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core, sampleData } from './helpers/load-core.mjs';
import { fakeDocument } from './helpers/fake-dom.mjs';

globalThis.document = fakeDocument;
await import('../../assets/js/dom.js');
await import('../../assets/js/data-note.js');

function sourcesText(coverage) {
  const data = sampleData();
  data.sources[0].coverage = coverage;
  const container = fakeDocument.createElement('div');
  globalThis.TornadoUI.showSources(container, data, Core.buildPlaceIndex(data));
  return container.textContent;
}

test('offices that have not filed yet are named, for one month or several', () => {
  assert.match(sourcesText('Tornadoes 2026-01 to 2026-08; nothing filed yet by LZK, JAN for 2026-08 (preliminary)'),
    /nothing filed yet by NWS Little Rock and NWS Jackson for 2026-08 [(]preliminary[)]/);
  assert.match(sourcesText('nothing filed yet by TSA for 2026-07; LZK, SHV, MEG for 2026-08'),
    /by NWS Tulsa for 2026-07; NWS Little Rock, NWS Shreveport, and NWS Memphis for 2026-08/);
});

test('an unknown office keeps its code, and other capitals are left alone', () => {
  assert.match(sourcesText('nothing filed yet by XYZ for 2026-08'), /by NWS XYZ for 2026-08/);
  assert.match(sourcesText('NWS and SPC rows for 1977-2025, JAN to DEC'), /: NWS and SPC rows for 1977-2025, JAN to DEC [(]/);
});
