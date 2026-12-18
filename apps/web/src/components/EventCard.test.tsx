import { render, screen } from '@testing-library/react';
import { EventCard } from './EventCard';
import type { OutsydeEvent } from '../types';

const event: OutsydeEvent = {
  id: 'e03',
  title: 'Owambe Nights Live',
  category: 'owambe',
  city: 'lagos',
  area: 'Ikeja',
  venue: 'Grand Pavilion Hall',
  startsAt: '2026-12-19T19:00:00+01:00',
  priceMin: 25000,
  priceMax: 150000,
  ticketUrl: 'https://example.com/tickets/e03',
};

describe('EventCard', () => {
  it('shows the title, date, venue and price', () => {
    render(<EventCard event={event} tonight={false} />);
    expect(screen.getByRole('heading', { name: 'Owambe Nights Live' })).toBeInTheDocument();
    expect(screen.getByText('Sat, 19 Dec, 7 PM')).toBeInTheDocument();
    expect(screen.getByText('Grand Pavilion Hall, Ikeja')).toBeInTheDocument();
    expect(screen.getByText('From ₦25,000')).toBeInTheDocument();
    expect(screen.getByText('19 Dec')).toBeInTheDocument();
  });

  it('is one link that opens the ticket page safely in a new tab', () => {
    render(<EventCard event={event} tonight={false} />);
    const link = screen.getByRole('link', { name: /Owambe Nights Live/ });
    expect(link).toHaveAttribute('href', 'https://example.com/tickets/e03');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
    expect(link).toHaveAttribute('rel', expect.stringContaining('noreferrer'));
  });

  it('only shows the Tonight sticker for tonight', () => {
    const { rerender } = render(<EventCard event={event} tonight={false} />);
    expect(screen.queryByText('Tonight')).not.toBeInTheDocument();
    rerender(<EventCard event={event} tonight />);
    expect(screen.getByText('Tonight')).toBeInTheDocument();
  });

  it('shows Free for free events', () => {
    render(<EventCard event={{ ...event, priceMin: 0, priceMax: undefined }} tonight={false} />);
    expect(screen.getByText('Free')).toBeInTheDocument();
  });

  it('uses the flyer image when there is one, and keeps the title for screen readers', () => {
    render(<EventCard event={{ ...event, flyerUrl: 'https://example.com/flyer.jpg' }} tonight={false} />);
    expect(screen.getByRole('img', { name: 'Flyer for Owambe Nights Live' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Owambe Nights Live' })).toBeInTheDocument();
  });
});