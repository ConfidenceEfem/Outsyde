export const MAX_ROWS = 500;
export const MAX_TEXT_LENGTH = 1_000_000;

export class CsvError extends Error {}

/** Spreadsheets pasted from Excel or Google Sheets are separated by tabs; CSV files by commas (or semicolons) */
function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r\n|\n|\r/, 1)[0] ?? '';
  let inQuotes = false;
  const counts: Record<string, number> = { '\t': 0, ',': 0, ';': 0 };
  for (const ch of firstLine) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && ch in counts) counts[ch] = (counts[ch] ?? 0) + 1;
  }
  return (['\t', ';', ','] as const).reduce((best, d) => ((counts[d] ?? 0) > (counts[best] ?? 0) ? d : best), ',');
}

/** Reads text into rows of cells. Handles quotes, commas inside quotes, doubled quotes and line breaks inside cells. */
export function parseCsv(input: string, delimiter = detectDelimiter(input)): string[][] {
  const text = input.replace(/^\uFEFF/, '');
  const records: string[][] = [];
  let field = '';
  let record: string[] = [];
  let inQuotes = false;

  const endField = () => {
    record.push(field);
    field = '';
  };
  const endRecord = () => {
    endField();
    records.push(record);
    record = [];
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"' && field === '') inQuotes = true; // a quote only opens a cell at its very start
    else if (ch === delimiter) endField();
    else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      endRecord();
    } else if (ch === '\n') endRecord();
    else field += ch;
  }
  if (inQuotes) throw new CsvError('A cell that starts with a quote mark never ends. Check for a missing closing quote.');
  if (field !== '' || record.length > 0) endRecord();
  return records;
}

export interface Table {
  headers: string[];
  rows: Record<string, string>[];
  /** For each row, its row number in the original spreadsheet (the header is row 1) */
  sheetRows: number[];
}

/** Turns pasted or uploaded text into rows keyed by their column heading */
export function parseTable(text: string): Table {
  if (text.length > MAX_TEXT_LENGTH) throw new CsvError('That is too big. Split it into smaller files of up to 500 events.');
  const records = parseCsv(text);

  // keep each record's original position, then drop completely empty ones
  const numbered = records.map((cells, i) => ({ cells, sheetRow: i + 1 })).filter((r) => r.cells.some((c) => c.trim() !== ''));
  const header = numbered[0];
  if (!header) throw new CsvError('There is nothing to import yet. Paste your spreadsheet, including the heading row.');

  const headers = header.cells.map((h) => h.trim());

  const body = numbered.slice(1);
  if (body.length === 0) throw new CsvError('Only the heading row was found. Add at least one event below it.');
  if (body.length > MAX_ROWS) throw new CsvError(`That has ${body.length} events. Import up to ${MAX_ROWS} at a time.`);

  const rows = body.map(({ cells }) =>
    Object.fromEntries(
      headers.flatMap((h, i) => (h === '' ? [] : [[h, (cells[i] ?? '').trim()] as [string, string]])),
    ),
  );
  return { headers: headers.filter((h) => h !== ''), rows, sheetRows: body.map((r) => r.sheetRow) };
}