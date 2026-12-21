import { useState } from 'react';
import { Link } from 'react-router';
import { ApiRequestError, expectShape } from '../api';
import { useAuth } from '../auth';
import { CsvError, MAX_TEXT_LENGTH, parseTable, type Table } from '../csv';
import { inputClass, primaryButton, secondaryButton } from '../ui';
import { z } from 'zod';

const resultSchema = z.object({
  dryRun: z.boolean(),
  summary: z.object({
    total: z.number(),
    ready: z.number(),
    duplicate: z.number(),
    past: z.number(),
    invalid: z.number(),
    inserted: z.number().optional(),
  }),
  rows: z.array(
    z.object({
      row: z.number(),
      status: z.enum(['ready', 'duplicate', 'past', 'invalid']),
      title: z.string().optional(),
      errors: z.array(z.string()).optional(),
    }),
  ),
});
type ImportResult = z.infer<typeof resultSchema>;

/** Reads a chosen file as text, in browsers and test environments alike */
function readText(file: File): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

const REQUIRED = 'Title, Type, City, Area, Venue, Date, Time, Price, Ticket Link';
const OPTIONAL = 'End Date, End Time, Image Link, Platform, Description, Address, Featured';

export function ImportPage() {
  const { api } = useAuth();
  const [text, setText] = useState('');
  const [table, setTable] = useState<Table | null>(null);
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [done, setDone] = useState<ImportResult | null>(null);
  const [publish, setPublish] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<'check' | 'import' | null>(null);

  function changeText(next: string) {
    setText(next);
    setTable(null);
    setPreview(null);
    setDone(null);
    setProblem(null);
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_TEXT_LENGTH) {
      changeText('');
      setProblem('That file is too big. Split it into smaller files of up to 500 events.');
      return;
    }
    try {
      changeText(await readText(file));
    } catch {
      setProblem('That file could not be read.');
    }
  }

  async function check() {
    if (busy) return;
    setProblem(null);
    setDone(null);
    let parsed: Table;
    try {
      parsed = parseTable(text);
    } catch (err) {
      setPreview(null);
      setTable(null);
      setProblem(err instanceof CsvError ? err.message : 'That could not be read as a spreadsheet.');
      return;
    }
    setBusy('check');
    try {
      const result = expectShape(resultSchema, await api('POST', '/admin/events/import', { rows: parsed.rows, dryRun: true }));
      setTable(parsed);
      setPreview(result);
    } catch (err) {
      setPreview(null);
      setProblem(err instanceof ApiRequestError ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(null);
    }
  }

  async function runImport() {
    if (busy || !table || !preview) return;
    setProblem(null);
    setBusy('import');
    try {
      const result = expectShape(resultSchema, await api('POST', '/admin/events/import', { rows: table.rows, dryRun: false, publish }));
      setDone(result);
      setPreview(null);
      setTable(null);
      setText('');
    } catch (err) {
      setProblem(err instanceof ApiRequestError ? err.message : 'Something went wrong. Nothing may have been saved. Check the events list.');
    } finally {
      setBusy(null);
    }
  }

  const rowLabel = (n: number) => `Row ${table?.sheetRows[n - 1] ?? n + 1}`;
  const issues = preview?.rows.filter((r) => r.status === 'invalid') ?? [];

  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-2xl">Import events</h1>
      <p className="mt-2 text-sm text-muted">
        Paste events from a spreadsheet (copy the cells, including the heading row) or choose a CSV file. You will see a
        check of every row before anything is saved.
      </p>

      <details className="mt-4 rounded-2xl border border-line bg-raised p-4 text-sm">
        <summary className="cursor-pointer font-semibold">Which columns do I need?</summary>
        <div className="mt-3 flex flex-col gap-2 text-muted">
          <p>
            <span className="font-semibold text-chalk">Needed:</span> {REQUIRED}
          </p>
          <p>
            <span className="font-semibold text-chalk">Optional:</span> {OPTIONAL}
          </p>
          <p>Dates like 20/12/2026 (day first). Times like 8pm or 20:00. Prices like 5000, 5000-15000 or free.</p>
          <p>Type is one of concert, party, owambe, festival, food, comedy or gospel. City is Lagos, Abuja, Port Harcourt, Ibadan or Calabar.</p>
        </div>
      </details>

      {done && (
        <div role="status" className="mt-6 rounded-2xl border border-palm/60 bg-raised p-5 text-sm">
          <p className="font-display text-lg">Imported {done.summary.inserted ?? 0} events</p>
          <p className="mt-1 text-muted">
            Skipped {done.summary.duplicate} already listed, {done.summary.past} already past and {done.summary.invalid} with
            problems.
          </p>
          <Link to="/admin" className={secondaryButton + ' mt-4'}>
            See the events
          </Link>
        </div>
      )}

      <div className="mt-6 flex flex-col gap-3">
        <label htmlFor="import-text" className="text-sm font-semibold">
          Your spreadsheet
        </label>
        <textarea
          id="import-text"
          value={text}
          onChange={(e) => changeText(e.target.value)}
          spellCheck={false}
          placeholder={'Title\tType\tCity\tArea\tVenue\tDate\tTime\tPrice\tTicket Link'}
          className={inputClass + ' h-56 py-3 font-mono text-xs'}
        />
        <div className="flex flex-wrap items-center gap-3">
          <label className={secondaryButton + ' h-11 cursor-pointer'}>
            Choose a file
            <input
              type="file"
              accept=".csv,.tsv,.txt,text/csv,text/plain"
              onChange={(e) => {
                void onFile(e.target.files?.[0]);
                e.target.value = '';
              }}
              className="sr-only"
            />
          </label>
          <button type="button" onClick={() => void check()} disabled={busy !== null || text.trim() === ''} className={primaryButton}>
            {busy === 'check' ? 'Checking…' : 'Check spreadsheet'}
          </button>
        </div>
      </div>

      {problem && (
        <p role="alert" className="mt-4 rounded-xl border border-pepper/60 bg-raised px-4 py-3 text-sm">
          {problem}
        </p>
      )}

      {preview && (
        <section aria-label="Check results" className="mt-8">
          <h2 className="font-display text-xl">
            {preview.summary.ready} of {preview.summary.total} events are ready
          </h2>
          <ul className="mt-3 flex flex-wrap gap-2 text-sm">
            <li className="rounded-full border border-palm px-3 py-1">{preview.summary.ready} ready</li>
            <li className="rounded-full border border-line px-3 py-1">{preview.summary.duplicate} already listed</li>
            <li className="rounded-full border border-line px-3 py-1">{preview.summary.past} already past</li>
            <li className={'rounded-full border px-3 py-1 ' + (preview.summary.invalid ? 'border-pepper' : 'border-line')}>
              {preview.summary.invalid} with problems
            </li>
          </ul>

          {issues.length > 0 && (
            <div className="mt-5">
              <h3 className="font-semibold">Rows to fix (these will be skipped)</h3>
              <ul className="mt-2 flex flex-col gap-2">
                {issues.map((r) => (
                  <li key={r.row} className="rounded-xl border border-line bg-raised p-3 text-sm">
                    <p className="font-semibold">
                      {rowLabel(r.row)}
                      {r.title ? `: ${r.title}` : ''}
                    </p>
                    <ul className="mt-1 list-disc pl-5 text-muted">
                      {(r.errors ?? []).map((e, i) => (
                        <li key={i}>{e}</li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {preview.summary.ready > 0 ? (
            <div className="mt-6 flex flex-col gap-4 rounded-2xl border border-line bg-raised p-5">
              <label className="flex items-center gap-3 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={publish}
                  onChange={(e) => setPublish(e.target.checked)}
                  className="h-5 w-5 accent-[#ffc61a]"
                />
                Put them on the site straight away
              </label>
              <p className="text-sm text-muted">
                {publish ? 'The events will be live as soon as they are imported.' : 'The events will wait in your Waiting list until you approve them.'}
              </p>
              <button type="button" onClick={() => void runImport()} disabled={busy !== null} className={primaryButton + ' self-start'}>
                {busy === 'import' ? 'Importing…' : `Import ${preview.summary.ready} events`}
              </button>
            </div>
          ) : (
            <p className="mt-6 text-sm text-muted">There is nothing to import yet. Fix the rows above and check again.</p>
          )}
        </section>
      )}
    </div>
  );
}