// One made-up file for each of the seven states, and tornadoes that crossed from one to another.
import { Core, sampleData } from './load-core.mjs';
import { sampleFor } from './state-sample.mjs';

/** Every id is the state's own, so nothing is in two files until a test puts it there. */
export function sampleFiles() {
  return Core.STATES.map(({ code }) => {
    const data = code === 'AR' ? sampleData() : sampleFor(code);
    for (const record of [...data.tornadoes, ...data.lastNight.warnings]) record.id += `-${code}`;
    return data;
  });
}

export const fileOf = (files, code) => files.find((file) => Core.stateOfData(file).code === code);

/**
 * Puts one tornado in several files. `parts` maps a state's code to what only its file says:
 * `share`, and whatever else, such as `cities`. Each part is in the state's county 019.
 */
export function addCrossing(files, whole, parts) {
  for (const [code, { share, ...own }] of Object.entries(parts)) {
    const file = fileOf(files, code);
    const base = sampleData().tornadoes.find(({ id }) => id === 'split-known');
    delete base.ar;
    const { fips } = Core.STATES.find((state) => state.code === code);
    file.tornadoes.push({ ...base, id: 'crossing', counties: [`${fips}019`], ...whole, [code.toLowerCase()]: share, ...own });
  }
  return files;
}

export const share = (inj, fat, rest = {}) => ({ ef: 1, inj, fat, lenMi: 10, widYd: 100, ...rest });
