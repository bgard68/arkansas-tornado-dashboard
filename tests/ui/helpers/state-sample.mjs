// The sample data as another state's file would hold it: its own ids, share key and `state`.
import { Core, sampleData } from './load-core.mjs';

export function sampleFor(code) {
  const state = Core.STATES.find((entry) => entry.code === code);
  const text = JSON.stringify(sampleData())
    .replaceAll('"ar":', `"${code.toLowerCase()}":`)
    .replace(/"05(\d{3}|\d{5})"/g, `"${state.fips}$1"`);
  const { schemaVersion, ...rest } = JSON.parse(text);
  return { schemaVersion, state: code, ...rest };
}
