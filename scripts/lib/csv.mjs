// RFC 4180 CSV: quoted fields, doubled quotes, and line breaks inside quotes.

/**
 * Yields [line number, fields] for every record. Quoted text runs to its closing quote,
 * so a field may hold commas and line breaks. An unclosed quote throws: the file is cut short.
 */
function* records(text) {
  let position = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  let line = 1;
  while (position < text.length) {
    const fields = [];
    const startLine = line;
    let endOfRecord = false;
    while (!endOfRecord) {
      let value = '';
      if (text[position] === '"') {
        position += 1;
        for (;;) {
          const quote = text.indexOf('"', position);
          if (quote === -1) throw new Error(`CSV quote opened on line ${startLine} is never closed`);
          value += text.slice(position, quote);
          position = quote + 1;
          if (text[position] !== '"') break;
          value += '"';
          position += 1;
        }
        line += value.split('\n').length - 1;
      }
      const start = position;
      while (position < text.length && text[position] !== ',' && text[position] !== '\n') position += 1;
      value += text.slice(start, position);
      endOfRecord = text[position] !== ',';
      if (endOfRecord && value.endsWith('\r')) value = value.slice(0, -1);
      fields.push(value);
      position += 1;
    }
    line += 1;
    if (fields.length > 1 || fields[0] !== '') yield [startLine, fields];
  }
}

/**
 * Parses CSV into objects keyed by header name.
 * @param {string} text
 * @param {{required: string[], keep?: (row: object) => boolean, onBadRow: (line: number, reason: string) => void}} options
 *   `keep` limits what is held in memory; a row with the wrong number of fields goes to `onBadRow`.
 */
export function parseCsv(text, { required, keep = () => true, onBadRow }) {
  const all = records(text);
  const first = all.next();
  if (first.done) throw new Error('CSV is empty');
  const header = first.value[1];
  const missing = required.filter((name) => !header.includes(name));
  if (missing.length > 0) throw new Error(`CSV is missing columns: ${missing.join(', ')}`);
  const rows = [];
  let total = 0;
  for (const [line, fields] of all) {
    total += 1;
    if (fields.length !== header.length) {
      onBadRow(line, `has ${fields.length} fields, expected ${header.length}`);
      continue;
    }
    const row = Object.fromEntries(header.map((name, index) => [name, fields[index]]));
    if (keep(row)) rows.push(row);
  }
  return { rows, total };
}
