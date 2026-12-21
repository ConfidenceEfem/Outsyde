import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router';
import { formatStubDate } from '../../lib/dates';
import { formatPrice } from '../../lib/format';
import { ApiRequestError, expectShape } from '../api';
import { useAuth } from '../auth';
import { adminListSchema, cityLabel, type AdminEvent, type EventStatus } from '../types';
import { dangerButton, inputClass, primaryButton, secondaryButton } from '../ui';

const PAGE_SIZE = 20;
type Filter = 'all' | EventStatus;

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Waiting for approval' },
  { id: 'approved', label: 'Live' },
  { id: 'rejected', label: 'Rejected' },
];

const STATUS_LOOK: Record<EventStatus, { label: string; className: string }> = {
  pending: { label: 'Waiting', className: 'bg-danfo text-ink' },
  approved: { label: 'Live', className: 'bg-palm text-ink' },
  rejected: { label: 'Rejected', className: 'bg-pepper text-chalk' },
};

export function EventsAdminPage() {
  const { api } = useAuth();
  const location = useLocation();
  const notice = (location.state as { notice?: string } | null)?.notice;

  const [filter, setFilter] = useState<Filter>('all');
  const [queryInput, setQueryInput] = useState('');
  const [query, setQuery] = useState('');
  const [offset, setOffset] = useState(0);
  const [reload, setReload] = useState(0);

  const [data, setData] = useState<{ events: AdminEvent[]; total: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) });
    if (filter !== 'all') params.set('status', filter);
    if (query) params.set('q', query);

    api('GET', `/admin/events?${params}`)
      .then((body) => {
        if (cancelled) return;
        const parsed = expectShape(adminListSchema, body);
        // the last event on a page was removed: step back a page
        if (parsed.events.length === 0 && offset > 0) {
          setOffset(Math.max(0, offset - PAGE_SIZE));
          return;
        }
        setData(parsed);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof ApiRequestError ? err.message : 'Could not load events.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [api, filter, query, offset, reload]);

  async function act(id: string, work: () => Promise<unknown>) {
    setBusyId(id);
    setActionError(null);
    try {
      await work();
      setReload((n) => n + 1);
    } catch (err) {
      setActionError(err instanceof ApiRequestError ? err.message : 'That did not work. Please try again.');
    } finally {
      setBusyId(null);
      setConfirmId(null);
    }
  }

  const change = (id: string, patch: object) => act(id, () => api('PATCH', `/admin/events/${id}`, patch));
  const remove = (id: string) => act(id, () => api('DELETE', `/admin/events/${id}`));

  function onSearch(e: FormEvent) {
    e.preventDefault();
    setOffset(0);
    setQuery(queryInput.trim());
  }

  const total = data?.total ?? 0;
  const events = data?.events ?? [];
  const from = total === 0 ? 0 : offset + 1;
  const to = Math.min(offset + PAGE_SIZE, total);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-2xl">Events</h1>
        <Link to="/admin/events/new" className={primaryButton}>
          Add event
        </Link>
      </div>

      {notice && (
        <p role="status" className="mt-4 rounded-xl border border-palm/60 bg-raised px-4 py-3 text-sm">
          {notice}
        </p>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              onClick={() => {
                setFilter(f.id);
                setOffset(0);
              }}
              className={
                'rounded-full border px-4 py-2 text-sm font-semibold ' +
                (filter === f.id ? 'border-danfo bg-danfo text-ink' : 'border-line text-chalk hover:border-muted')
              }
            >
              {f.label}
            </button>
          ))}
        </div>
        <form role="search" onSubmit={onSearch} className="ml-auto flex gap-2">
          <label htmlFor="admin-search" className="sr-only">
            Search events
          </label>
          <input
            id="admin-search"
            type="search"
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder="Search by name or venue"
            className={inputClass + ' w-56'}
          />
          <button type="submit" className={secondaryButton + ' h-11'}>
            Search
          </button>
        </form>
      </div>

      {actionError && (
        <p role="alert" className="mt-4 rounded-xl border border-pepper/60 bg-raised px-4 py-3 text-sm">
          {actionError}
        </p>
      )}

      {error ? (
        <div role="alert" className="mt-6 rounded-2xl border border-line bg-raised p-8 text-center">
          <p className="font-display text-xl">We could not load the events</p>
          <p className="mt-2 text-sm text-muted">{error}</p>
          <button type="button" onClick={() => setReload((n) => n + 1)} className={primaryButton + ' mt-5'}>
            Try again
          </button>
        </div>
      ) : loading && !data ? (
        <p role="status" className="mt-8 text-sm text-muted">
          Loading events…
        </p>
      ) : events.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-line bg-raised p-8 text-center text-sm text-muted">
          {query || filter !== 'all' ? 'No events match this search.' : 'No events yet. Add the first one.'}
        </p>
      ) : (
        <>
          <ul className="mt-6 flex flex-col gap-3" aria-busy={loading}>
            {events.map((e) => {
              const look = STATUS_LOOK[e.status];
              const busy = busyId === e.id;
              return (
                <li key={e.id} className="rounded-2xl border border-line bg-raised p-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link to={`/admin/events/${e.id}`} className="font-display text-lg text-chalk hover:underline">
                          {e.title}
                        </Link>
                        <span className={'rounded-md px-2 py-0.5 text-xs font-bold ' + look.className}>{look.label}</span>
                        {e.featured && (
                          <span className="rounded-md border border-danfo px-2 py-0.5 text-xs font-bold text-danfo">
                            Featured
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-sm text-muted">
                        {formatStubDate(e.startsAt)}, {e.venue}, {cityLabel(e.city)}
                      </p>
                      <p className="mt-0.5 text-sm text-muted">
                        {formatPrice(e.priceMin, e.priceMax)}, added by {e.source}
                         {e.submitterEmail ? `, ${e.submitterEmail}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {confirmId === e.id ? (
                        <>
                          <span className="text-sm">Delete this event for good?</span>
                          <button type="button" disabled={busy} onClick={() => void remove(e.id)} className={dangerButton}>
                            Yes, delete
                          </button>
                          <button type="button" onClick={() => setConfirmId(null)} className={secondaryButton}>
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          {e.status !== 'approved' && (
                            <button
                              type="button"
                              disabled={busy}
                              aria-label={`Approve ${e.title}`}
                              onClick={() => void change(e.id, { status: 'approved' })}
                              className={secondaryButton}
                            >
                              Approve
                            </button>
                          )}
                          {e.status !== 'rejected' && (
                            <button
                              type="button"
                              disabled={busy}
                              aria-label={`Reject ${e.title}`}
                              onClick={() => void change(e.id, { status: 'rejected' })}
                              className={secondaryButton}
                            >
                              Reject
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            aria-label={`${e.featured ? 'Unfeature' : 'Feature'} ${e.title}`}
                            onClick={() => void change(e.id, { featured: !e.featured })}
                            className={secondaryButton}
                          >
                            {e.featured ? 'Unfeature' : 'Feature'}
                          </button>
                          <Link to={`/admin/events/${e.id}`} className={secondaryButton} aria-label={`Edit ${e.title}`}>
                            Edit
                          </Link>
                          <button
                            type="button"
                            disabled={busy}
                            aria-label={`Delete ${e.title}`}
                            onClick={() => setConfirmId(e.id)}
                            className={secondaryButton}
                          >
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="mt-6 flex items-center justify-between gap-4">
            <p className="text-sm text-muted">
              Showing {from} to {to} of {total}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={offset === 0 || loading}
                onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                className={secondaryButton}
              >
                Previous
              </button>
              <button
                type="button"
                disabled={offset + PAGE_SIZE >= total || loading}
                onClick={() => setOffset(offset + PAGE_SIZE)}
                className={secondaryButton}
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}