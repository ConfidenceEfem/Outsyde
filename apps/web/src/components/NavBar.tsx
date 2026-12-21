import { CITIES, type CityId } from '../types';
import { Select } from './Select';

interface Props {
  query: string;
  onQuery: (q: string) => void;
  city: CityId | 'all';
  onCity: (c: CityId | 'all') => void;
}

const cityOptions = [{ value: 'all', label: 'All Nigeria' }, ...CITIES.map((c) => ({ value: c.id, label: c.label }))];

const pin = (
  <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10 18s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10Z" />
    <circle cx="10" cy="8" r="2.2" />
  </svg>
);

export function NavBar({ query, onQuery, city, onCity }: Props) {
  return (
    <header className="sticky top-0 z-30 border-b border-t-[3px] border-b-line border-t-danfo bg-night/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
        <a href="/" className="order-1 font-display text-2xl leading-none text-chalk">
          Out<span className="text-danfo">Syde</span>
        </a>

        <div className="order-3 w-full sm:order-2 sm:mx-auto sm:w-auto sm:max-w-xl sm:flex-1">
          <label htmlFor="event-search" className="sr-only">
            Search events
          </label>
          <div className="relative">
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <circle cx="9" cy="9" r="6" />
              <path d="m14 14 4 4" />
            </svg>
            <input
              id="event-search"
              type="search"
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              placeholder="Search events, venues or areas"
              className="h-10 w-full rounded-full border border-line bg-raised pl-10 pr-4 text-sm text-chalk placeholder:text-muted"
            />
          </div>
        </div>

               <div className="order-2 ml-auto flex items-center gap-4 sm:order-3 sm:ml-0">
          <a href="/submit" className="hidden text-sm font-semibold text-chalk hover:text-danfo sm:inline">
            Submit an event
          </a>
          <Select
            label="City"
            value={city}
            onChange={(v) => onCity(v as CityId | 'all')}
            options={cityOptions}
            active={city !== 'all'}
            icon={pin}
          />
        </div>
      </div>
    </header>
  );
}