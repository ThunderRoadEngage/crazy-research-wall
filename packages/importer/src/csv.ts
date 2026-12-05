import { parse } from 'csv-parse/sync';

export type CsvRecord = Record<string, string>;

export class CsvError extends Error {
  override readonly name = 'CsvError';
}

/**
 * Parse RFC 4180 CSV (quoted fields with commas, quotes and newlines) into records keyed by the
 * header row. Fails if a required column is missing, a row has the wrong number of fields, or a
 * header is duplicated. Values are kept verbatim (no trimming, no type casting).
 */
export function parseCsv(text: string, required: readonly string[], file: string): CsvRecord[] {
  let rows: string[][];
  try {
    rows = parse(text, {
      bom: true,
      relax_column_count: false,
      skip_empty_lines: true,
    }) as string[][];
  } catch (err) {
    throw new CsvError(file + ': ' + (err instanceof Error ? err.message : String(err)));
  }
  const header = rows[0];
  if (!header) throw new CsvError(file + ': empty file');
  if (new Set(header).size !== header.length) throw new CsvError(file + ': duplicate header');
  const missing = required.filter((c) => !header.includes(c));
  if (missing.length) throw new CsvError(file + ': missing columns ' + missing.join(', '));
  return rows.slice(1).map((cells) => {
    const rec: CsvRecord = {};
    header.forEach((h, i) => {
      rec[h] = cells[i] ?? '';
    });
    return rec;
  });
}
