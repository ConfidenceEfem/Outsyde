import { useMemo, useState } from 'react';
import { CITIES, type OutsydeEvent } from './types';
import {
  DEFAULT_FILTERS,
  featuredEvents,
  filterEvents,
  groupByMonth,
  isTonight,
  type Filters,
} from './lib/filters';
import type { EventsState } from './hooks/useEvents';
import { NavBar } from './components/NavBar';
import { HeroSlider } from './components/HeroSlider';
import { FilterBar } from './components/FilterBar';
import { EventCard } from './components/EventCard';
import { GridSkeleton, SliderSkeleton } from './components/Skeletons';

interface Props {
  state: EventsState;
  onRetry: () => void;
  /** Lets tests pin the current time */
  now?: Date;
}

const NO_EVENTS: OutsydeEvent[] = [];

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-6 rounded-2xl border border-line bg-raised p-8 text-center">
      <p className="font-display text-xl">{title}</p>
      {children}
    </div>
  );
}

export function EventsBrowser({ state, onRetry, now: nowProp }: Props) {
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const now = nowProp ?? new Date();
  const events = state.status === 'ready' ? state.events : NO_EVENTS;

  const results = useMemo(() => filterEvents(events, filters, now), [events, filters, nowProp]);
  const groups = useMemo(() => groupByMonth(results, now), [results, nowProp]);
  const featured = useMemo(() => featuredEvents(events, filters.city, now), [events, filters.city, nowProp]);

  const cityLabel =
    filters.city === 'all' ? 'across Nigeria' : `in ${CITIES.find((c) => c.id === filters.city)?.label}`;
  const filtersActive = JSON.stringify(filters) !== JSON.stringify(DEFAULT_FILTERS);
  const clear = () => setFilters(DEFAULT_FILTERS);

  return (
    <div>
      <NavBar
        query={filters.query}
        onQuery={(query) => setFilters({ ...filters, query })}
        city={filters.city}
        onCity={(city) => setFilters({ ...filters, city })}
      />

      <main className="mx-auto max-w-7xl px-4 pb-16 pt-5">
        <h1 className="sr-only">OutSyde: events across Nigeria</h1>

        {state.status === 'loading' && <SliderSkeleton />}
        {state.status === 'ready' && featured.length > 0 && (
          <HeroSlider key={featured.map((e) => e.id).join(',')} events={featured} now={now} />
        )}

        <div className="mt-6">
          <FilterBar filters={filters} onChange={setFilters} now={now} />
        </div>

        {state.status === 'loading' && <GridSkeleton />}

        {state.status === 'error' && (
          <div role="alert">
            <Notice title="We could not load the events">
              <p className="mx-auto mt-2 max-w-md text-sm text-muted">
                Check your connection and try again. If it keeps happening, the server may be busy.
              </p>
              <button
                type="button"
                onClick={onRetry}
                className="mt-5 rounded-full bg-danfo px-5 py-2.5 text-sm font-bold text-ink"
              >
                Try again
              </button>
            </Notice>
          </div>
        )}

        {state.status === 'ready' && (
          <>
            <div className="mb-2 mt-8 flex items-baseline justify-between gap-4">
              <h2 className="font-display text-xl sm:text-2xl" aria-live="polite">
                {results.length} {results.length === 1 ? 'event' : 'events'} {cityLabel}
              </h2>
              {filtersActive && (
                <button
                  type="button"
                  onClick={clear}
                  className="text-sm font-semibold text-danfo underline underline-offset-4"
                >
                  Clear filters
                </button>
              )}
            </div>

            {events.length === 0 ? (
              <Notice title="No events are listed yet">
                <p className="mx-auto mt-2 max-w-md text-sm text-muted">
                  New events are added all the time. Check back soon.
                </p>
              </Notice>
            ) : results.length === 0 ? (
              <Notice title="No events match these filters">
                <p className="mx-auto mt-2 max-w-md text-sm text-muted">
                  Try another date or city, or clear the filters to see everything coming up.
                </p>
                <button
                  type="button"
                  onClick={clear}
                  className="mt-5 rounded-full bg-danfo px-5 py-2.5 text-sm font-bold text-ink"
                >
                  Clear filters
                </button>
              </Notice>
            ) : (
              groups.map((g) => (
                <section key={g.key} aria-labelledby={`month-${g.key}`} className="mt-7">
                  <h3 id={`month-${g.key}`} className="mb-4 font-display text-lg text-chalk">
                    {g.title}
                  </h3>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                    {g.events.map((e) => (
                      <EventCard key={e.id} event={e} tonight={isTonight(e, now)} />
                    ))}
                  </div>
                </section>
              ))
            )}
          </>
        )}
      </main>

           <footer className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-wrap items-start justify-between gap-6 px-4 py-8 text-sm text-muted">
          <p className="max-w-xl">
            Event details come from organizers and ticket sellers and can change. Please check with them before you go.
          </p>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 font-semibold text-chalk">
            <a href="/submit" className="underline underline-offset-4">
              Submit your event
            </a>
            <a href="/privacy" className="underline underline-offset-4">
              Privacy
            </a>
            <a href="/terms" className="underline underline-offset-4">
              Terms
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}