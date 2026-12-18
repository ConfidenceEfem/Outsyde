import { act, fireEvent, render, screen } from '@testing-library/react';
import { HeroSlider } from './HeroSlider';
import type { OutsydeEvent } from '../types';

const mk = (id: string, title: string): OutsydeEvent => ({
  id,
  title,
  category: 'party',
  city: 'lagos',
  area: 'Lekki',
  venue: 'Test Venue',
  startsAt: '2026-12-20T20:00:00+01:00',
  priceMin: 10000,
  ticketUrl: `https://example.com/${id}`,
  featured: true,
});

const events = [mk('a', 'Alpha Night'), mk('b', 'Bravo Bash'), mk('c', 'Charlie Jam')];
const NOW = new Date('2026-12-16T10:00:00Z');

const activeDot = () =>
  screen.getAllByRole('button', { name: /Show slide/ }).findIndex((b) => b.getAttribute('aria-current') === 'true');

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('HeroSlider', () => {
  it('starts on the first slide and shows only that slide to assistive tech', () => {
    render(<HeroSlider events={events} now={NOW} />);
    expect(activeDot()).toBe(0);
    expect(screen.getByRole('link', { name: 'Get tickets for Alpha Night' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Get tickets for Bravo Bash' })).not.toBeInTheDocument();
  });

  it('moves with the next and previous buttons, wrapping around', () => {
    render(<HeroSlider events={events} now={NOW} />);
    fireEvent.click(screen.getByRole('button', { name: 'Next slide' }));
    expect(activeDot()).toBe(1);
    expect(screen.getByRole('link', { name: 'Get tickets for Bravo Bash' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Previous slide' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous slide' }));
    expect(activeDot()).toBe(2); // wrapped from the first to the last
  });

  it('jumps to a slide from its dot', () => {
    render(<HeroSlider events={events} now={NOW} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show slide 3' }));
    expect(screen.getByRole('link', { name: 'Get tickets for Charlie Jam' })).toBeInTheDocument();
  });

  it('advances by itself, and stops while the mouse is over it', () => {
    vi.useFakeTimers();
    render(<HeroSlider events={events} now={NOW} intervalMs={1000} />);
    const region = screen.getByRole('region', { name: 'Featured events' });

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(activeDot()).toBe(1);

    fireEvent.mouseEnter(region);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(activeDot()).toBe(1);

    fireEvent.mouseLeave(region);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(activeDot()).toBe(2);
  });

  it('does not move by itself when the visitor prefers reduced motion', () => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    render(<HeroSlider events={events} now={NOW} intervalMs={1000} />);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(activeDot()).toBe(0);
  });

  it('swipes between slides on touch screens', () => {
    render(<HeroSlider events={events} now={NOW} />);
    const region = screen.getByRole('region', { name: 'Featured events' });
    fireEvent.touchStart(region, { touches: [{ clientX: 300 }] });
    fireEvent.touchEnd(region, { changedTouches: [{ clientX: 100 }] });
    expect(activeDot()).toBe(1);
  });

  it('has no controls with a single slide, and renders nothing with none', () => {
    const { rerender, container } = render(<HeroSlider events={[events[0]!]} now={NOW} />);
    expect(screen.queryByRole('button', { name: 'Next slide' })).not.toBeInTheDocument();
    rerender(<HeroSlider events={[]} now={NOW} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the Tonight tag only for events happening tonight', () => {
    const tonight = new Date('2026-12-20T15:00:00Z');
    render(<HeroSlider events={[events[0]!]} now={tonight} />);
    expect(screen.getByText('Tonight')).toBeInTheDocument();
  });
});