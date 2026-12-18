import { act, renderHook, waitFor } from '@testing-library/react';
import { useEvents } from './useEvents';
import type { OutsydeEvent } from '../types';

const event = { id: '1', title: 'One' } as OutsydeEvent;

describe('useEvents', () => {
  it('starts loading, then has the events', async () => {
    const fetcher = vi.fn().mockResolvedValue([event]);
    const { result } = renderHook(() => useEvents(fetcher));
    expect(result.current.state).toEqual({ status: 'loading' });
    await waitFor(() => expect(result.current.state).toEqual({ status: 'ready', events: [event] }));
  });

  it('reports an error, and loads again on retry', async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce([event]);
    const { result } = renderHook(() => useEvents(fetcher));
    await waitFor(() => expect(result.current.state.status).toBe('error'));

    act(() => result.current.retry());
    expect(result.current.state.status).toBe('loading');
    await waitFor(() => expect(result.current.state).toEqual({ status: 'ready', events: [event] }));
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('cancels the request when the page is left, and ignores a late answer', async () => {
    let signal: AbortSignal | undefined;
    let finish: (e: OutsydeEvent[]) => void = () => {};
    const fetcher = vi.fn((s: AbortSignal) => {
      signal = s;
      return new Promise<OutsydeEvent[]>((resolve) => {
        finish = resolve;
      });
    });
    const { result, unmount } = renderHook(() => useEvents(fetcher));
    unmount();
    expect(signal?.aborted).toBe(true);
    await act(async () => finish([event]));
    expect(result.current.state).toEqual({ status: 'loading' });
  });
});