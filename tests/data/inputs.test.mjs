import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { ALLOWED_HOSTS } from '../../scripts/lib/config.mjs';
import { gatherInputs, newestStormEventsFile, parseFeatures } from '../../scripts/lib/inputs.mjs';
import { windowForNight } from '../../scripts/lib/time.mjs';

const nameFor = (year, stamp = '20261119') => `StormEvents_details-ftp_v1.0_d${year}_c${stamp}.csv.gz`;
const features = (list) => JSON.stringify({ features: list });

const PRODUCT = '202612230537-KLZK-WFUS54-TORLZK';
const tornadoWarning = (product) => ({ properties: { phenomena: 'TO', significance: 'W', status: 'NEW', product_id: product } });

/** Runs gatherInputs against a fake `get` that answers by file name and keeps every request. */
async function gather({ warnings = [tornadoWarning(PRODUCT)], warningText = '/O.NEW.KLZK.TO.W.0048/', years } = {}) {
  const requests = [];
  const listed = years ?? Array.from({ length: 50 }, (_, index) => 1977 + index);
  const answers = [
    [/^ncei-index/, listed.map((year) => `<a href="${nameFor(year)}">`).join('\n')], [/csv\.gz$/, gzipSync('EVENT_ID\n1\n')],
    [/^iem-warnings/, features(warnings)], [/^warning-/, warningText], [/\.json$/, features([])], [/./, 'text'],
  ];
  const get = async (name, url, { parse, immutable = false }) => {
    requests.push({ name, url: new URL(url), immutable });
    const [, content] = answers.find(([pattern]) => pattern.test(name));
    return { value: parse(Buffer.from(content)), retrieved: '2026-12-23T12:00:00Z' };
  };
  return { inputs: await gatherInputs(get, windowForNight('2026-12-22')), requests };
}

test('feature lists that are cut short, refused or missing are not taken for a full answer', () => {
  const parse = (value) => parseFeatures(Buffer.from(JSON.stringify(value)));
  assert.deepEqual(parse({ features: [1] }), [1]);
  assert.throws(() => parse({ features: [], exceededTransferLimit: true }), /cut short/);
  assert.throws(() => parse({ features: [], properties: { exceededTransferLimit: true } }), /cut short/);
  assert.throws(() => parse({ error: { code: 500 } }), /error/);
  assert.throws(() => parse({}), /no feature list/);
  assert.throws(() => parseFeatures(Buffer.from('<html>')), SyntaxError);
});

test('the newest NCEI file of the right year is chosen', () => {
  const index = [nameFor(2026, '20260915'), nameFor(2026, '20261119'), nameFor(2025, '20261220'), nameFor(2026, '20260323')].join(' ');
  assert.equal(newestStormEventsFile(index, 2026), nameFor(2026, '20261119'));
  assert.throws(() => newestStormEventsFile(index, 2024), /no Storm Events file for 2024/);
});

test('every request goes to a listed host over https', async () => {
  const { requests } = await gather();
  for (const { url } of requests) {
    assert.equal(url.protocol, 'https:');
    assert.ok(ALLOWED_HOSTS.has(url.host), url.host);
  }
});

test('last night\'s warnings and this year\'s reports are asked for exactly', async () => {
  const { requests } = await gather();
  const queryOf = (pattern) => requests.find(({ name }) => pattern.test(name)).url.searchParams;
  const warnings = queryOf(/^iem-warnings/);
  assert.deepEqual([warnings.get('sts'), warnings.get('ets')], ['2026-12-22T18:00:00Z', '2026-12-23T18:00:00Z']);
  assert.deepEqual(warnings.getAll('wfos').sort(), ['JAN', 'LZK', 'MEG', 'SHV', 'TSA']);
  const reports = queryOf(/^iem-reports/);
  assert.deepEqual([reports.get('sts'), reports.get('ets')], ['202601010600', '202612231800']);
});

test('each past year of the window is read once, unzipped, and the current year separately', async () => {
  const { inputs, requests } = await gather();
  assert.equal(inputs.pastStormEvents.length, 49);
  assert.equal(inputs.pastStormEvents[0].readText(), 'EVENT_ID\n1\n');
  assert.equal(inputs.stormEvents.name, nameFor(2026));
  assert.equal(new Set(requests.map(({ name }) => name)).size, requests.length, 'every file has a name of its own');
  await assert.rejects(gather({ years: [1977, 1978] }), /no Storm Events file for 1979/);
});

test('only files whose content never changes are exempt from a refresh', async () => {
  const { requests } = await gather();
  const fixed = requests.filter(({ immutable }) => immutable).map(({ name }) => name);
  assert.ok(fixed.every((name) => /^(StormEvents_details.*_c\d{8}|warning-\d{12})/.test(name)), fixed.join());
  assert.equal(fixed.length, 51);
});

test('the official text of each new tornado warning is fetched', async () => {
  const other = { properties: { phenomena: 'SV', significance: 'W', status: 'NEW', product_id: 'ignored' } };
  const { inputs, requests } = await gather({ warnings: [tornadoWarning(PRODUCT), other] });
  assert.deepEqual([...inputs.warningTexts.keys()], [PRODUCT]);
  assert.equal(requests.filter(({ name }) => name.startsWith('warning-')).length, 1);
  await assert.rejects(gather({ warningText: 'Product not found' }), /not a new NWS warning/);
  await assert.rejects(gather({ warningText: `/O.NEW.KLZK.TO.W.0048/${'x'.repeat(1_000_000)}` }), /too long/);
});

test('a product id from the warning list cannot change the address or the file name', async () => {
  for (const id of ['../../etc/passwd', `${PRODUCT}/../x`, `${PRODUCT}?a=1`, '', null, `${PRODUCT}\n`]) {
    await assert.rejects(gather({ warnings: [tornadoWarning(id)] }), /product id/, String(id));
  }
});
