import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createReport, errorMessages, formatProblems, formatReport, printable } from '../../scripts/lib/report.mjs';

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

test('an error is printed with what caused it', () => {
  const failed = new Error('Download failed after 1 attempt(s): https://data.example/a.zip', { cause: new Error('HTTP 404') });
  assert.equal(errorMessages(failed), 'Download failed after 1 attempt(s): https://data.example/a.zip; cause: HTTP 404');
  assert.equal(errorMessages(new Error('nothing behind it')), 'nothing behind it');
  // A cause of a cause, one that has a code and no message, and one that is no error at all.
  const refused = Object.assign(new Error(''), { code: 'ECONNREFUSED' });
  const offline = new Error('Download failed', { cause: new TypeError('fetch failed', { cause: refused }) });
  assert.equal(errorMessages(offline), 'Download failed; cause: fetch failed; cause: ECONNREFUSED');
  assert.equal(errorMessages(new Error('stopped', { cause: 'by hand' })), 'stopped; cause: by hand');
  assert.equal(errorMessages(new Error('stopped', { cause: new RangeError('') })), 'stopped; cause: RangeError');
});

test('hostile text in an error or in its cause cannot forge a line, and a long chain is cut short', () => {
  for (const text of HOSTILE) {
    const printed = errorMessages(new Error(`outer${text}`, { cause: new Error(`inner${text}`, { cause: `text${text}` }) }));
    assert.doesNotMatch(printed, UNPRINTABLE, JSON.stringify(text));
    assert.match(printed, /^outer.*; cause: inner.*; cause: text/);
  }
  // A chain of a thousand stands for one that leads back to itself, which would never end.
  let chain = 'the first cause';
  for (let depth = 999; depth >= 1; depth -= 1) chain = new Error(`error ${depth}`, { cause: chain });
  assert.equal(errorMessages(chain), 'error 1; cause: error 2; cause: error 3; cause: error 4; cause: error 5');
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
