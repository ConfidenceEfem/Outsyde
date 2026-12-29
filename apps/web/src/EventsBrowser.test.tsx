import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EventsBrowser } from './EventsBrowser';
import { sampleEvents } from './data/sampleEvents';

const NOW = new Date('2026-12-14T10:00:00Z'); // Monday

const ready = { status: 'ready', events: sampleEvents } as const;

function setup(state: Parameters<typeof EventsBrowser>[0]['state'] = ready, onRetry = () => {}) {
  render(<EventsBrowser state={state} onRetry={onRetry} now={NOW} />);
  return userEvent.setup();
}

const count = (text: string) => screen.getByRole('heading', { level: 2, name: text });

describe('EventsBrowser', () => {
  it('opens with the featured slider and every upcoming event', () => {
    setup();
    expect(screen.getByRole('region', { name: 'Featured events' })).toBeInTheDocument();
    // the 12 Dec brunch has already happened, so it is hidden
    expect(count('15 events across Nigeria')).toBeInTheDocument();
    expect(screen.queryByText('Soft Life Brunch')).not.toBeInTheDocument();
  });

  it('groups events under their month', () => {
    setup();
    const months = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(months).toEqual(['December 2026', 'January 2027', 'February 2027', 'March 2027', 'April 2027']);
  });

  it('filters by city from the navbar', async () => {
    const user = setup();
    await user.selectOptions(screen.getByRole('combobox', { name: 'City' }), 'abuja');
    expect(count('3 events in Abuja')).toBeInTheDocument();
  });

  it('filters by date, type and budget with the dropdowns', async () => {
    const user = setup();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Date' }), 'month:2027-02');
    expect(count('2 events across Nigeria')).toBeInTheDocument();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Type' }), 'festival');
    expect(count('1 event across Nigeria')).toBeInTheDocument();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Budget' }), 'u10k');
    expect(screen.getByText('No events match these filters')).toBeInTheDocument();
  });

  it('searches as you type', async () => {
    const user = setup();
    await user.type(screen.getByRole('searchbox', { name: 'Search events' }), 'carnival');
    expect(count('2 events across Nigeria')).toBeInTheDocument();
  });

  it('follows the chosen city in the slider, and hides it when nothing is featured there', async () => {
    const user = setup();
    expect(screen.getByRole('button', { name: 'Next slide' })).toBeInTheDocument();

    await user.selectOptions(screen.getByRole('combobox', { name: 'City' }), 'abuja');
    const slider = screen.getByRole('region', { name: 'Featured events' });
    expect(within(slider).getByRole('link', { name: 'Get tickets for New Year Rooftop Jam' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next slide' })).not.toBeInTheDocument();

    await user.selectOptions(screen.getByRole('combobox', { name: 'City' }), 'ibadan');
    expect(screen.queryByRole('region', { name: 'Featured events' })).not.toBeInTheDocument();
  });

  it('explains an empty result and lets you clear the filters', async () => {
    const user = setup();
    await user.selectOptions(screen.getByRole('combobox', { name: 'City' }), 'abuja');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Budget' }), 'free');
    expect(screen.getByText('No events match these filters')).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]!);
    expect(count('15 events across Nigeria')).toBeInTheDocument();
  });

  it('shows placeholders while loading, with the filters already in place', () => {
    setup({ status: 'loading' });
    expect(screen.getByRole('status', { name: 'Loading events' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Date' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument();
  });

  it('shows a friendly error with a working retry button', async () => {
    let retries = 0;
    const user = setup({ status: 'error' }, () => {
      retries += 1;
    });
    expect(screen.getByRole('alert')).toHaveTextContent('We could not load the events');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retries).toBe(1);
  });

  it('says so when no events are listed at all, instead of blaming the filters', () => {
    setup({ status: 'ready', events: [] });
    expect(screen.getByText('No events are listed yet')).toBeInTheDocument();
    expect(screen.queryByText('No events match these filters')).not.toBeInTheDocument();
  });
  
  it('invites organizers to submit their event, from the top bar and the footer', () => {
    setup();
    const links = screen.getAllByRole('link', { name: /Submit (an|your) event/ });
    expect(links).toHaveLength(2);
    for (const link of links) expect(link).toHaveAttribute('href', '/submit');
  });
  
  it('has a footer with privacy and terms links, and no development notice', () => {
    setup();
    const footer = within(screen.getByRole('navigation', { name: 'Footer' }));
    expect(footer.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy');
    expect(footer.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms');
    expect(screen.queryByText(/sample listings/)).not.toBeInTheDocument();
    expect(screen.queryByText(/in development/)).not.toBeInTheDocument();
    expect(screen.getByText(/check with them before you go/i)).toBeInTheDocument();
  });
});