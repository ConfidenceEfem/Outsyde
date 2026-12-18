import { CATEGORIES, type Category } from '../types';
import {
  upcomingMonths,
  valueToWhen,
  whenToValue,
  type Budget,
  type Filters,
} from '../lib/filters';
import { Select, type Option } from './Select';

interface Props {
  filters: Filters;
  onChange: (next: Filters) => void;
  now: Date;
}

const BUDGET_OPTIONS: Option[] = [
  { value: 'any', label: 'Any price' },
  { value: 'free', label: 'Free' },
  { value: 'u10k', label: 'Under ₦10,000' },
  { value: 'u30k', label: 'Under ₦30,000' },
  { value: 'u100k', label: 'Under ₦100,000' },
];

export function FilterBar({ filters, onChange, now }: Props) {
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });

  const dateOptions: Option[] = [
    { value: 'any', label: 'Any date' },
    { value: 'tonight', label: 'Tonight' },
    { value: 'weekend', label: 'This weekend' },
    ...upcomingMonths(now, 5).map((m) => ({ value: `month:${m.key}`, label: m.label })),
  ];

  const typeOptions: Option[] = [
    { value: 'all', label: 'All types' },
    ...CATEGORIES.map((c) => ({ value: c.id, label: c.label })),
  ];

  return (
    <section aria-label="Filter events" className="flex flex-wrap gap-3">
      <Select
        label="Date"
        value={whenToValue(filters.when)}
        onChange={(v) => set({ when: valueToWhen(v) })}
        options={dateOptions}
        active={filters.when.kind !== 'any'}
      />
      <Select
        label="Type"
        value={filters.category}
        onChange={(v) => set({ category: v as Category | 'all' })}
        options={typeOptions}
        active={filters.category !== 'all'}
      />
      <Select
        label="Budget"
        value={filters.budget}
        onChange={(v) => set({ budget: v as Budget })}
        options={BUDGET_OPTIONS}
        active={filters.budget !== 'any'}
      />
    </section>
  );
}