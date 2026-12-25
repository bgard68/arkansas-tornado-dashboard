// The State menu: the mouse opens a state at once, arrow keys never leave the page by themselves.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Core } from './helpers/load-core.mjs';
import { fakeDocument } from './helpers/fake-dom.mjs';

globalThis.document = fakeDocument;
let showPageAgain = null;
globalThis.addEventListener = (type, listener) => {
  assert.equal(type, 'pageshow');
  showPageAgain = listener;
};
await import('../../assets/js/dom.js');
await import('../../assets/js/state-picker.js');

function picker() {
  const [select, confirm] = [fakeDocument.createElement('select'), fakeDocument.createElement('button')];
  const opened = [];
  globalThis.TornadoUI.initStatePicker({ select, confirm, go: (code) => opened.push(code) });
  const press = (key) => {
    const event = { key, stopped: false, preventDefault() { this.stopped = true; } };
    select.listeners.get('keydown')(event);
    return event.stopped;
  };
  const change = (code) => {
    select.value = code;
    select.listeners.get('change')();
  };
  return { select, confirm, opened, press, change, point: () => select.listeners.get('pointerdown')() };
}

test('it lists the seven states with the shown one chosen', () => {
  const { select, confirm } = picker();
  assert.deepEqual(select.children.map(({ textContent }) => textContent), Core.STATES.map(({ name }) => name));
  assert.deepEqual(select.children.map(({ attributes }) => attributes.get('value')), Core.STATES.map(({ code }) => code));
  assert.equal(select.value, 'AR');
  assert.equal(confirm.hidden, true);
});

test('choosing with the mouse or a touch opens the state', () => {
  const { opened, change, press, point } = picker();
  press('ArrowDown');
  point();
  change('TX');
  assert.deepEqual(opened, ['TX']);
});

test('arrow keys only offer the state; the button or Enter opens it', () => {
  const { confirm, opened, press, change } = picker();
  for (const code of ['LA', 'MS']) {
    press('ArrowDown');
    change(code);
  }
  assert.deepEqual(opened, []);
  assert.equal(confirm.hidden, false);
  assert.equal(confirm.textContent, 'Show Mississippi');
  confirm.listeners.get('click')();
  assert.deepEqual(opened, ['MS']);
  assert.equal(press('Enter'), true); // the browser must not open the list as well
  assert.deepEqual(opened, ['MS', 'MS']);
});

test('going back to the shown state withdraws the offer', () => {
  const { confirm, opened, press, change } = picker();
  press('ArrowDown');
  change('LA');
  press('ArrowUp');
  change('AR');
  assert.equal(confirm.hidden, true);
  press('Enter');
  assert.deepEqual(opened, []);
});

test('in an opened list, Enter opens the state marked there and not an earlier one', () => {
  const { opened, press, change } = picker();
  press('ArrowDown');
  change('LA');
  press(' '); // opens the list
  press('ArrowDown');
  assert.equal(press('Enter'), false);
  assert.deepEqual(opened, []);
  change('TX');
  assert.deepEqual(opened, ['TX']);
});

test('a page brought back by the Back button shows its own state again', () => {
  const { select, confirm, press, change } = picker();
  press('ArrowDown');
  change('LA');
  showPageAgain();
  assert.equal(select.value, 'AR');
  assert.equal(confirm.hidden, true);
});

test('the page also offers all states, first', () => {
  const [select, confirm] = [fakeDocument.createElement('select'), fakeDocument.createElement('button')];
  const opened = [];
  globalThis.TornadoUI.initStatePicker({ select, confirm, go: (code) => opened.push(code), choices: Core.STATE_CHOICES });
  assert.deepEqual(select.children.map(({ textContent }) => textContent), ['All states', ...Core.STATES.map(({ name }) => name)]);
  assert.equal(select.value, 'AR');
  select.listeners.get('keydown')({ key: 'ArrowUp', preventDefault() {} });
  select.value = 'ALL';
  select.listeners.get('change')();
  assert.equal(confirm.textContent, 'Show All states');
  assert.deepEqual(opened, []);
  confirm.listeners.get('click')();
  assert.deepEqual(opened, ['ALL']);
});
