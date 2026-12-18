import { useCallback, useEffect, useState } from 'react';
import { fetchEvents } from '../api/events';
import type { OutsydeEvent } from '../types';

export type EventsState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; events: OutsydeEvent[] };

export function useEvents(fetcher: (signal: AbortSignal) => Promise<OutsydeEvent[]> = fetchEvents) {
  const [state, setState] = useState<EventsState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });

    fetcher(controller.signal)
      .then((events) => {
        if (!controller.signal.aborted) setState({ status: 'ready', events });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: 'error' });
      });

    return () => controller.abort();
  }, [fetcher, attempt]);

  const retry = useCallback(() => setAttempt((a) => a + 1), []);
  return { state, retry };
}