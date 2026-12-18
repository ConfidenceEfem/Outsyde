import { useEffect, useMemo, useRef, useState } from 'react';
import type { OutsydeEvent } from '../types';
import { CITIES } from '../types';
import { formatStubDate } from '../lib/dates';
import { formatPrice } from '../lib/format';
import { isTonight } from '../lib/filters';
import { posterBackground } from '../lib/poster';
import { Poster } from './Poster';

interface Props {
  events: OutsydeEvent[];
  now: Date;
  intervalMs?: number;
}

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const chevron = (dir: 'left' | 'right') => (
  <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={dir === 'left' ? 'm12 5-5 5 5 5' : 'm8 5 5 5-5 5'} />
  </svg>
);

export function HeroSlider({ events, now, intervalMs = 6000 }: Props) {
  const count = events.length;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduceMotion = useMemo(prefersReducedMotion, []);
  const touchStart = useRef<number | null>(null);

  const go = (i: number) => setIndex(((i % count) + count) % count);

  useEffect(() => {
    if (paused || reduceMotion || count < 2) return;
    const id = setInterval(() => setIndex((i) => (i + 1) % count), intervalMs);
    return () => clearInterval(id);
  }, [paused, reduceMotion, count, intervalMs, index]);

  if (count === 0) return null;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured events"
      className="relative overflow-hidden rounded-2xl bg-raised"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onTouchStart={(e) => {
        touchStart.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        const start = touchStart.current;
        const end = e.changedTouches[0]?.clientX;
        touchStart.current = null;
        if (start === null || end === undefined || Math.abs(end - start) < 40) return;
        go(index + (end < start ? 1 : -1));
      }}
    >
      <div
        className="flex transition-transform duration-500 ease-out motion-reduce:transition-none"
        style={{ transform: `translateX(-${index * 100}%)` }}
      >
        {events.map((e, i) => {
          const active = i === index;
          const hasFlyer = Boolean(e.flyerUrl);
          const city = CITIES.find((c) => c.id === e.city)?.label;
          return (
            <div
              key={e.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${count}`}
              aria-hidden={!active}
              inert={!active}
              className="relative h-[290px] min-w-full sm:h-[380px]"
            >
              {/* backdrop */}
              {hasFlyer ? (
                <img
                  src={e.flyerUrl}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-2xl"
                />
              ) : (
                <div className="absolute inset-0" style={posterBackground(e.category, e.id)} />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-night/90 via-night/55 to-night/20 sm:bg-gradient-to-r sm:from-night/90 sm:via-night/60 sm:to-night/10" />

              {/* poster on the right, like a billboard */}
              <div aria-hidden="true" className="absolute right-10 top-1/2 hidden w-[210px] -translate-y-1/2 rotate-3 shadow-2xl shadow-black/60 sm:block lg:right-20 lg:w-[250px]">
                <Poster event={e} className="rounded-xl" />
              </div>

              {/* text */}
              <div className="absolute inset-0 flex flex-col justify-end gap-3 p-5 sm:max-w-[60%] sm:justify-center sm:gap-4 sm:p-12">
                <div className="flex gap-2 text-xs font-bold">
                  {isTonight(e, now) && <span className="rounded-md bg-pepper px-2 py-1 text-chalk">Tonight</span>}
                  {city && <span className="rounded-md bg-chalk/15 px-2 py-1 text-chalk backdrop-blur">{city}</span>}
                </div>
                <p className="font-display text-3xl leading-[1.02] text-chalk sm:text-5xl">{e.title}</p>
                <p className="text-sm font-medium text-chalk/90 sm:text-base">
                  {formatStubDate(e.startsAt)}
                  <br />
                  {e.venue}, {e.area}
                </p>
                <div className="flex items-center gap-4">
                  <a
                    href={e.ticketUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Get tickets for ${e.title}`}
                    className="rounded-full bg-danfo px-5 py-2.5 text-sm font-bold text-ink"
                  >
                    Get tickets
                  </a>
                  <span className="text-sm font-semibold text-chalk">{formatPrice(e.priceMin, e.priceMax)}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {count > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous slide"
            onClick={() => go(index - 1)}
            className="absolute left-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-night/60 text-chalk backdrop-blur hover:bg-night/80 sm:flex"
          >
            {chevron('left')}
          </button>
          <button
            type="button"
            aria-label="Next slide"
            onClick={() => go(index + 1)}
            className="absolute right-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-night/60 text-chalk backdrop-blur hover:bg-night/80 sm:flex"
          >
            {chevron('right')}
          </button>
          <div role="group" aria-label="Choose slide" className="absolute bottom-3 right-4 flex gap-0.5 sm:left-12 sm:right-auto">
            {events.map((e, i) => (
              <button
                key={e.id}
                type="button"
                aria-label={`Show slide ${i + 1}`}
                aria-current={i === index}
                onClick={() => go(i)}
                className="p-1.5"
              >
                <span className={'block h-2 rounded-full transition-all ' + (i === index ? 'w-6 bg-danfo' : 'w-2 bg-chalk/50')} />
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}