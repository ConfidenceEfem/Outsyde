import { CATEGORIES, CITIES } from '../../types';
import type { EventFormValues } from '../eventForm';
import { inputClass, textareaClass } from '../ui';
import { Field } from './Field';

interface Props {
  values: EventFormValues;
  errors: Record<string, string>;
  set: <K extends keyof EventFormValues>(key: K, value: EventFormValues[K]) => void;
}

/** The event details, shared by the admin form and the public "Submit your event" form */
export function EventFields({ values, errors, set }: Props) {
  return (
    <>
      <Field name="title" label="Event name" error={errors.title}>
        {(c) => <input {...c} value={values.title} onChange={(e) => set('title', e.target.value)} className={inputClass} />}
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field name="category" label="Type" error={errors.category}>
          {(c) => (
            <select {...c} value={values.category} onChange={(e) => set('category', e.target.value)} className={inputClass}>
              <option value="">Choose a type</option>
              {CATEGORIES.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.label}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field name="city" label="City" error={errors.city}>
          {(c) => (
            <select {...c} value={values.city} onChange={(e) => set('city', e.target.value)} className={inputClass}>
              <option value="">Choose a city</option>
              {CITIES.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.label}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field name="venue" label="Venue" error={errors.venue}>
          {(c) => <input {...c} value={values.venue} onChange={(e) => set('venue', e.target.value)} className={inputClass} />}
        </Field>
        <Field name="area" label="Area" error={errors.area} hint="For example Lekki, Wuse II, GRA">
          {(c) => <input {...c} value={values.area} onChange={(e) => set('area', e.target.value)} className={inputClass} />}
        </Field>
      </div>

      <Field name="address" label="Street address (optional)" error={errors.address}>
        {(c) => <input {...c} value={values.address} onChange={(e) => set('address', e.target.value)} className={inputClass} />}
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field name="startsAt" label="Starts" error={errors.startsAt} hint="Nigerian time">
          {(c) => (
            <input {...c} type="datetime-local" value={values.startsAt} onChange={(e) => set('startsAt', e.target.value)} className={inputClass} />
          )}
        </Field>
        <Field name="endsAt" label="Ends (optional)" error={errors.endsAt} hint="Leave empty if there is no set end">
          {(c) => (
            <input {...c} type="datetime-local" value={values.endsAt} onChange={(e) => set('endsAt', e.target.value)} className={inputClass} />
          )}
        </Field>
        <Field name="priceMin" label="Lowest ticket price (₦)" error={errors.priceMin} hint="Enter 0 for free">
          {(c) => (
            <input {...c} inputMode="numeric" value={values.priceMin} onChange={(e) => set('priceMin', e.target.value)} className={inputClass} />
          )}
        </Field>
        <Field name="priceMax" label="Highest ticket price (₦, optional)" error={errors.priceMax}>
          {(c) => (
            <input {...c} inputMode="numeric" value={values.priceMax} onChange={(e) => set('priceMax', e.target.value)} className={inputClass} />
          )}
        </Field>
      </div>

      <Field name="ticketUrl" label="Ticket link" error={errors.ticketUrl} hint="Where people buy tickets">
        {(c) => (
          <input {...c} type="url" inputMode="url" value={values.ticketUrl} onChange={(e) => set('ticketUrl', e.target.value)} className={inputClass} placeholder="https://" />
        )}
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field name="ticketPlatform" label="Ticket platform (optional)" error={errors.ticketPlatform}>
          {(c) => <input {...c} value={values.ticketPlatform} onChange={(e) => set('ticketPlatform', e.target.value)} className={inputClass} />}
        </Field>
        <Field name="flyerUrl" label="Flyer image link (optional)" error={errors.flyerUrl} hint="A direct link to the flyer image">
          {(c) => (
            <input {...c} type="url" inputMode="url" value={values.flyerUrl} onChange={(e) => set('flyerUrl', e.target.value)} className={inputClass} placeholder="https://" />
          )}
        </Field>
      </div>

      <Field name="description" label="Description (optional)" error={errors.description}>
        {(c) => <textarea {...c} value={values.description} onChange={(e) => set('description', e.target.value)} className={textareaClass} />}
      </Field>
    </>
  );
}