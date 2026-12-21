import { CsvError, MAX_ROWS, parseCsv, parseTable } from './csv';

describe('parseCsv', () => {
  it('reads simple rows', () => {
    expect(parseCsv('a,b,c\n1,2,3')).toEqual([['a', 'b', 'c'], ['1', '2', '3']]);
  });

  it('handles commas, doubled quotes and line breaks inside quoted cells', () => {
    const text = 'name,note\n"Lagos, Nigeria","She said ""hi"""\n"two\nlines",x';
    expect(parseCsv(text)).toEqual([['name', 'note'], ['Lagos, Nigeria', 'She said "hi"'], ['two\nlines', 'x']]);
  });

  it('handles Windows and old Mac line endings', () => {
    expect(parseCsv('a,b\r\n1,2\r\n')).toEqual([['a', 'b'], ['1', '2']]);
    expect(parseCsv('a,b\r1,2')).toEqual([['a', 'b'], ['1', '2']]);
  });

  it('ignores the invisible marker Excel puts at the start of a file', () => {
    expect(parseCsv('\uFEFFa,b\n1,2')).toEqual([['a', 'b'], ['1', '2']]);
  });

  it('keeps empty cells', () => {
    expect(parseCsv('a,b,c\n1,,3\n,,')).toEqual([['a', 'b', 'c'], ['1', '', '3'], ['', '', '']]);
  });

  it('treats a quote in the middle of a cell as plain text', () => {
    expect(parseCsv('a,b\n5" screen,ok')).toEqual([['a', 'b'], ['5" screen', 'ok']]);
  });

  it('keeps symbols like the naira sign', () => {
    expect(parseCsv('price\n₦5,000'.replace('5,000', '5000'))).toEqual([['price'], ['₦5000']]);
  });

  it('reads text pasted from a spreadsheet, which is separated by tabs', () => {
    expect(parseCsv('Title\tPrice\nParty\t₦5,000')).toEqual([['Title', 'Price'], ['Party', '₦5,000']]);
  });

  it('reads semicolon-separated files', () => {
    expect(parseCsv('a;b\n1;2')).toEqual([['a', 'b'], ['1', '2']]);
  });

  it('is not fooled by separators inside quotes on the heading line', () => {
    expect(parseCsv('"a;b",c\n1,2')).toEqual([['a;b', 'c'], ['1', '2']]);
  });

  it('says clearly when a quote is never closed', () => {
    expect(() => parseCsv('a,b\n"oops,1')).toThrow(CsvError);
  });
});

describe('parseTable', () => {
  it('keys each row by its heading and remembers spreadsheet row numbers', () => {
    const t = parseTable('Title,Venue\n\nParty, Hall \n\n\nGala,Arena');
    expect(t.headers).toEqual(['Title', 'Venue']);
    expect(t.rows).toEqual([{ Title: 'Party', Venue: 'Hall' }, { Title: 'Gala', Venue: 'Arena' }]);
    expect(t.sheetRows).toEqual([3, 6]); // blank rows are skipped but the numbers still match the sheet
  });

  it('copes with short and long rows', () => {
    const t = parseTable('a,b,c\n1\n1,2,3,4,5');
    expect(t.rows).toEqual([{ a: '1', b: '', c: '' }, { a: '1', b: '2', c: '3' }]);
  });

  it('skips columns with no heading', () => {
    const t = parseTable('a,,c\n1,2,3');
    expect(t.rows).toEqual([{ a: '1', c: '3' }]);
    expect(t.headers).toEqual(['a', 'c']);
  });

  it('keeps even odd column names as ordinary data keys', () => {
    const t = parseTable('__proto__,constructor\nx,y');
    expect(Object.keys(t.rows[0]!)).toEqual(['__proto__', 'constructor']);
    expect(JSON.parse(JSON.stringify(t.rows[0]))).toEqual(JSON.parse('{"__proto__":"x","constructor":"y"}'));
  });

  it('explains empty or unusable input', () => {
    expect(() => parseTable('')).toThrow(/nothing to import/);
    expect(() => parseTable('  \n \n')).toThrow(/nothing to import/);
    expect(() => parseTable('Title,Date')).toThrow(/Only the heading row/);
    expect(() => parseTable(',,\n,,\n')).toThrow(/nothing to import/); // only empty cells
  });

  it('refuses more than the allowed number of events', () => {
    const rows = Array.from({ length: MAX_ROWS + 1 }, (_, i) => `Event ${i}`).join('\n');
    expect(() => parseTable('Title\n' + rows)).toThrow(/Import up to 500/);
    const ok = Array.from({ length: MAX_ROWS }, (_, i) => `Event ${i}`).join('\n');
    expect(parseTable('Title\n' + ok).rows).toHaveLength(MAX_ROWS);
  });

  it('refuses a huge file', () => {
    expect(() => parseTable('Title\n' + 'x'.repeat(1_000_001))).toThrow(/too big/);
  });
});