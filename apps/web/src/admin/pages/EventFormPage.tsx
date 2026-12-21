import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ApiRequestError, expectShape } from '../api';
import { useAuth } from '../auth';
import { EventFields } from '../components/EventFields';
import { Field } from '../components/Field';
import {
  EMPTY_FORM,
  eventToForm,
  toCreatePayload,
  toPatchPayload,
  validateForm,
  type EventFormValues,
} from '../eventForm';
import { adminSingleSchema, type EventStatus } from '../types';
import { inputClass, primaryButton, secondaryButton } from '../ui';

const FIELD_ORDER: (keyof EventFormValues)[] = [
  'title', 'category', 'city', 'area', 'venue', 'address', 'startsAt', 'endsAt',
  'priceMin', 'priceMax', 'ticketUrl', 'ticketPlatform', 'flyerUrl', 'description',
];

export function EventFormPage() {
  const { id } = useParams();
  const editing = Boolean(id);
  const { api } = useAuth();
  const navigate = useNavigate();

  const [values, setValues] = useState<EventFormValues>(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [loading, setLoading] = useState(editing);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    api('GET', `/admin/events/${id}`)
      .then((body) => {
        if (!cancelled) setValues(eventToForm(expectShape(adminSingleSchema, body).event));
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadError(
          err instanceof ApiRequestError && err.status === 404
            ? 'That event could not be found. It may have been deleted.'
            : 'Could not load this event. Please try again.',
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [api, id]);

  const set = <K extends keyof EventFormValues>(key: K, value: EventFormValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  function focusFirst(found: Record<string, string>) {
    const first = FIELD_ORDER.find((f) => found[f]);
    if (first) document.getElementById(`field-${first}`)?.focus();
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    setGeneral(null);

    const found = validateForm(values);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      focusFirst(found);
      return;
    }

    setSaving(true);
    try {
      if (editing) await api('PATCH', `/admin/events/${id}`, toPatchPayload(values));
      else await api('POST', '/admin/events', toCreatePayload(values));
      navigate('/admin', { state: { notice: editing ? 'Event saved.' : 'Event added.' } });
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 400 && err.issues.length > 0) {
        const fromServer: Record<string, string> = {};
        for (const issue of err.issues) fromServer[issue.path] = issue.message;
        setErrors(fromServer);
        focusFirst(fromServer);
        setGeneral('Some details need fixing. Check the fields marked below.');
      } else {
        setGeneral(err instanceof ApiRequestError ? err.message : 'Something went wrong. Please try again.');
      }
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <p role="status" className="text-sm text-muted">
        Loading event…
      </p>
    );
  }
  if (loadError) {
    return (
      <div role="alert" className="rounded-2xl border border-line bg-raised p-8 text-center">
        <p className="font-display text-xl">{loadError}</p>
        <Link to="/admin" className={primaryButton + ' mt-5'}>
          Back to events
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-2xl">{editing ? 'Edit event' : 'Add event'}</h1>

      <form onSubmit={onSubmit} noValidate className="mt-6 flex flex-col gap-5">
        {general && (
          <p role="alert" className="rounded-xl border border-pepper/60 bg-raised px-4 py-3 text-sm">
            {general}
          </p>
        )}

        <EventFields values={values} errors={errors} set={set} />

        <div className="grid items-end gap-5 sm:grid-cols-2">
          <Field name="status" label="Visibility">
            {(c) => (
              <select {...c} value={values.status} onChange={(e) => set('status', e.target.value as EventStatus)} className={inputClass}>
                <option value="approved">Live (shown on the site)</option>
                <option value="pending">Waiting (hidden)</option>
                <option value="rejected">Rejected (hidden)</option>
              </select>
            )}
          </Field>
          <label className="flex h-11 items-center gap-3 text-sm font-semibold">
            <input
              type="checkbox"
              checked={values.featured}
              onChange={(e) => set('featured', e.target.checked)}
              className="h-5 w-5 accent-[#ffc61a]"
            />
            Show in the featured slider
          </label>
        </div>

        <div className="flex items-center gap-3">
          <button type="submit" disabled={saving} className={primaryButton}>
            {saving ? 'Saving…' : editing ? 'Save changes' : 'Add event'}
          </button>
          <Link to="/admin" className={secondaryButton + ' h-11'}>
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}