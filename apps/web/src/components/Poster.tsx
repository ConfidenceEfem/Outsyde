import type { OutsydeEvent } from '../types';
import { plateTilt, posterBackground } from '../lib/poster';

interface Props {
  event: OutsydeEvent;
  className?: string;
}

/** The organizer's flyer, or a generated poster when there is none */
export function Poster({ event, className = '' }: Props) {
  const hasFlyer = Boolean(event.flyerUrl);

  return (
    <div
      className={'relative aspect-[4/5] overflow-hidden ' + className}
      style={hasFlyer ? undefined : posterBackground(event.category, event.id)}
    >
      {hasFlyer && (
        <img
          src={event.flyerUrl}
          alt={`Flyer for ${event.title}`}
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
      <h4
        className={
          hasFlyer
            ? 'sr-only'
            : 'absolute inset-x-2.5 bottom-3 rounded-md bg-chalk px-2.5 py-1.5 font-display text-[0.95rem] leading-[1.05] text-ink'
        }
        style={hasFlyer ? undefined : { transform: `rotate(${plateTilt(event.id)}deg)` }}
      >
        {event.title}
      </h4>
    </div>
  );
}