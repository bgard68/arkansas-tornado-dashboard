// The list of states, the state an address asks for, and data files that name their state.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STATE_CODES, stateProfile } from '../../scripts/lib/states.mjs';
import { Core, sampleData } from './helpers/load-core.mjs';
import { sampleFor } from './helpers/state-sample.mjs';

const OTHERS = ['LA', 'MS', 'MO', 'OK', 'TN', 'TX'];

test('the seven states have the right names and Census numbers', () => {
  assert.deepEqual(Core.STATES.map(({ code, name, fips }) => `${code} ${name} ${fips}`), [
    'AR Arkansas 05', 'LA Louisiana 22', 'MS Mississippi 28', 'MO Missouri 29', 'OK Oklahoma 40', 'TN Tennessee 47', 'TX Texas 48',
  ]);
  assert.deepEqual(Core.STATES.filter(({ area }) => area.one !== 'county').map(({ code, area }) => [code, area.many]), [['LA', 'parishes']]);
});

test('the page is about Arkansas until told otherwise, and an unknown state cannot be shown', () => {
  assert.equal(Core.shownState().code, 'AR');
  assert.throws(() => Core.showState('ZZ'), RangeError);
  assert.equal(Core.shownState().code, 'AR');
});

test('an address picks a listed state in either case', () => {
  for (const code of OTHERS) {
    assert.equal(Core.stateFromQuery(`?state=${code}`), code);
    assert.equal(Core.stateFromQuery(`?x=1&state=${code.toLowerCase()}`), code);
    assert.equal(Core.stateFromQuery(Core.queryForState(code)), code);
  }
  assert.equal(Core.queryForState('AR'), '');
});

test('anything else in the address means Arkansas and never reaches a path', () => {
  const hostile = ['', '?', '?state=', '?state=ZZ', '?state=TX/../../x', '?state=../data/x', '?state=TX%00', '?state= TX',
    '?state=%3Cscript%3E', '?state=//example.com/x.js', '?state=__proto__', '?state=constructor', '?state=%E0%A4%A', `?state=${'T'.repeat(99999)}`];
  for (const search of hostile) assert.equal(Core.stateFromQuery(search), 'AR', search.slice(0, 40));
});

test('every forecast office of the seven states has a name', () => {
  const offices = ['AMA', 'BRO', 'CRP', 'DVN', 'EAX', 'EPZ', 'EWX', 'FWD', 'HGX', 'HUN', 'JAN', 'LCH', 'LIX', 'LSX', 'LUB', 'LZK',
    'MAF', 'MEG', 'MOB', 'MRX', 'OHX', 'OUN', 'PAH', 'SGF', 'SHV', 'SJT', 'TSA'];
  for (const code of offices) assert.notEqual(Core.officeName(code), `NWS ${code}`);
  assert.equal(new Set(offices.map(Core.officeName)).size, 27);
  assert.equal(Core.officeName('LIX'), 'NWS New Orleans');
  assert.equal(Core.officeName('OUN'), 'NWS Norman');
});

test('each state has its own data file', () => {
  assert.equal(Core.stateDataPath('AR'), 'data/tornado-data.js');
  assert.deepEqual(OTHERS.map(Core.stateDataPath), OTHERS.map((code) => `assets/data/tornado-data-${code.toLowerCase()}.js`));
});

test('the page and the build agree about every state', () => {
  assert.deepEqual(Core.STATES.map(({ code }) => code), STATE_CODES);
  for (const state of Core.STATES) {
    const profile = stateProfile(state.code);
    assert.deepEqual([state.name, state.fips, state.area.One, state.area.Many], [profile.name, profile.fips, profile.countyWords.one, profile.countyWords.many]);
    assert.equal(Core.stateDataPath(state.code), profile.output);
    assert.equal(Core.shareKey(state), profile.shareKey);
    for (const office of profile.offices) assert.notEqual(Core.officeName(office), `NWS ${office}`);
  }
});

test('data is checked by the state it names, whatever the page shows', () => {
  for (const code of OTHERS) {
    assert.deepEqual(Core.validateData(sampleFor(code)), { ok: true, total: 0, problems: [] }, code);
  }
  assert.equal(Core.shownState().code, 'AR');
});

test('data that names an unknown state is refused', () => {
  for (const state of ['ZZ', 'tx', '', null, 48, {}]) {
    assert.deepEqual(Core.validateData({ ...sampleFor('TX'), state }).problems, ['the data file names an unknown state'], String(state));
  }
});

test('ids of another state are caught', () => {
  assert.match(Core.validateData({ ...sampleData(), state: 'TX' }).problems[0], /counties row 1: bad fips/);
  const { counties, ...rest } = sampleFor('TX');
  assert.match(Core.validateData({ ...rest, counties, places: sampleData().places }).problems[0], /places row 1: bad geoid/);
  for (const fips of ['4800', '480190', '48x19', ' 48019', 48019]) {
    const data = sampleFor('TX');
    data.counties[0].fips = fips;
    assert.match(Core.validateData(data).problems[0], /counties row 1: bad fips/, String(fips));
  }
});

test('the share of a border tornado must be under the code of the data\'s own state', () => {
  const data = sampleFor('TX');
  const split = data.tornadoes[2];
  split.ar = split.tx;
  delete split.tx;
  assert.match(Core.validateData(data).problems[0], /tornadoes row 3: bad tx/);
});

test('a share under the name of another state or of all states is refused', () => {
  for (const key of ['ar', 'la', 'all']) {
    for (const part of [null, { ef: 1, inj: 5, fat: 0, lenMi: 1, widYd: 10 }]) {
      const data = sampleFor('TX');
      data.tornadoes[2][key] = part;
      assert.deepEqual(Core.validateData(data).problems, ['tornadoes row 3: bad share of another state'], key);
    }
  }
});

test('all states can be asked for, but are not a state', () => {
  for (const search of ['?state=ALL', '?state=all', '?x=1&state=All']) assert.equal(Core.stateFromQuery(search), 'ALL');
  assert.equal(Core.queryForState('ALL'), '?state=ALL');
  for (const search of ['?state=ALLX', '?state=ALL/', '?state=A']) assert.equal(Core.stateFromQuery(search), 'AR', search);
  assert.deepEqual(Core.STATE_CHOICES.map(({ code }) => code), ['ALL', ...STATE_CODES]);
  assert.ok(!Core.STATES.includes(Core.ALL_STATES));
  assert.deepEqual(Core.validateData({ ...sampleFor('TX'), state: 'ALL' }).problems, ['the data file names an unknown state']);
});

test('the id of a county or city tells its state', () => {
  assert.deepEqual(['05019', '22019', '4801870'].map((id) => Core.stateOfPlace(id).code), ['AR', 'LA', 'TX']);
  assert.equal(Core.stateOfPlace('06037'), undefined);
});
