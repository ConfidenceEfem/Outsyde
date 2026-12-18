import type { OutsydeEvent } from '../types';
import { formatStubDate, stampParts } from '../lib/dates';
import { formatPrice } from '../lib/format';
import { Poster } from './Poster';

interface Props {
  event: OutsydeEvent;
  tonight: boolean;
}

export function EventCard({ event, tonight }: Props) {
  const { day, month } = stampParts(event.startsAt);

  return (
    <a
      href={event.ticketUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex flex-col gap-2.5 rounded-xl"
    >
      <div className="relative">
        <Poster event={event} className="rounded-xl" />
        <span className="absolute left-2 top-2 rounded-md bg-night/85 px-2 py-1 text-xs font-bold text-danfo backdrop-blur">
          {day} {month}
        </span>
        {tonight && (
          <span className="absolute right-2 top-2 rounded-md bg-pepper px-2 py-1 text-xs font-bold text-chalk">
            Tonight
          </span>
        )}
      </div>

      <div className="px-0.5">
        <p className="text-[13px] font-semibold text-chalk">{formatStubDate(event.startsAt)}</p>
        <p className="truncate text-[13px] text-muted">
          {event.venue}, {event.area}
        </p>
        <p className="mt-1 text-sm font-bold text-chalk">{formatPrice(event.priceMin, event.priceMax)}</p>
      </div>
    </a>
  );
}