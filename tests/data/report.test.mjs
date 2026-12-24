import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createReport, formatProblems, formatReport, printable } from '../../scripts/lib/report.mjs';

// Escape, bell, C1 control, line and paragraph separators, right-to-left override, zero-width space.
const HOSTILE = ['\u001b[2J', '\u0007', '\u009b31m', '\u2028', '\u2029', '\u202e', '\u200b', '\r\n## forged (1)'];
const UNPRINTABLE = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u;

test('no control character survives being made printable', () => {
  for (const text of HOSTILE) assert.doesNotMatch(printable(`a${text}b`), UNPRINTABLE, JSON.stringify(text));
  assert.equal(printable('Ozark, 5 mi — 100%'), 'Ozark, 5 mi — 100%');
});

test('hostile source text cannot forge a line in the printed report, wherever it sits', () => {
  const report = createReport();
  for (const text of HOSTILE) {
    report.add(`kind${text}`, { source: `spc${text}`, id: `1${text}`, reason: `why${text}`, name: text, list: [text] });
  }
  for (const line of formatReport(report.entries).split('\n')) {
    assert.doesNotMatch(line, UNPRINTABLE);
    assert.doesNotMatch(line, /^## forged/);
  }
});

test('a problem list prints one line per problem', () => {
  const lines = formatProblems(HOSTILE.map((text) => `bad ${text}`)).split('\n');
  assert.equal(lines.length, HOSTILE.length);
  for (const line of lines) assert.doesNotMatch(line, UNPRINTABLE);
});

test('the report counts each kind and names every record with its details', () => {
  const report = createReport();
  report.add('rejected-row', { source: 'spc', id: 'line 7', reason: 'has 3 fields' });
  report.add('excluded', { source: 'dat', id: '12', reason: 'not a tornado', milesInside: 0.4 });
  report.add('rejected-row', { source: 'ncei', id: '99', reason: 'bad time' });
  const text = formatReport(report.entries);
  assert.match(text, /## rejected-row \(2\)\n- \[spc line 7\] has 3 fields\n- \[ncei 99\] bad time/);
  assert.match(text, /## excluded \(1\)\n- \[dat 12\] not a tornado milesInside=0.4/);
});
