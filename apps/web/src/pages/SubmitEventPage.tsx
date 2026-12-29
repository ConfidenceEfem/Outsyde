import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { createRequester, ApiRequestError } from '../admin/api';
import { EventFields } from '../admin/components/EventFields';
import { Field } from '../admin/components/Field';
import { EMPTY_FORM, toCreatePayload, validateForm, type EventFormValues } from '../admin/eventForm';
import { inputClass, primaryButton, secondaryButton } from '../admin/ui';
import { lagosInputToIso } from '../lib/dates';

const FIELD_ORDER = [
  'title', 'category', 'city', 'area', 'venue', 'address', 'startsAt', 'endsAt',
  'priceMin', 'priceMax', 'ticketUrl', 'ticketPlatform', 'flyerUrl', 'description', 'submitterEmail', 'consent',
];

// The public site has no signed-in person, so a "session ended" answer means nothing here
const send = createRequester(() => {});

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function SubmitEventPage() {
  const [values, setValues] = useState<EventFormValues>(EMPTY_FORM);
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [trap, setTrap] = useState(''); // a hidden box; only bots fill it in
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [thanks, setThanks] = useState<string | null>(null);

  const set = <K extends keyof EventFormValues>(key: K, value: EventFormValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  function focusFirst(found: Record<string, string>) {
    const first = FIELD_ORDER.find((f) => found[f]);
    if (first) document.getElementById(`field-${first}`)?.focus();
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setGeneral(null);

    const found = validateForm(values);
    if (!found.startsAt && new Date(lagosInputToIso(values.startsAt)).getTime() <= Date.now()) {
      found.startsAt = 'The event must be in the future';
    }
    if (!EMAIL.test(email.trim()) || email.trim().length > 254) found.submitterEmail = 'Enter a valid email address';
    if (!consent) found.consent = 'Please tick the box to continue';
    setErrors(found);
    if (Object.keys(found).length > 0) {
      focusFirst(found);
      return;
    }

    // a stranger never chooses the status or featuring: those are left out completely
    const { status: _status, featured: _featured, ...details } = toCreatePayload(values);
    setBusy(true);
    try {
      const reply = (await send('POST', '/submissions', {
        ...details,
        submitterEmail: email.trim(),
        consent: true,
        ...(trap ? { website: trap } : {}),
      })) as { message?: string } | undefined;
      setThanks(reply?.message ?? 'Thank you. We will review your event before it appears on the site.');
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 400 && err.issues.length > 0) {
        const fromServer: Record<string, string> = {};
        for (const issue of err.issues) fromServer[issue.path] = issue.message;
        setErrors(fromServer);
        focusFirst(fromServer);
        setGeneral('Some details need fixing. Check the fields marked below.');
      } else if (err instanceof ApiRequestError && (err.status === 429 || err.status === 503)) {
        setGeneral(err.message);
      } else {
        setGeneral(err instanceof ApiRequestError && err.status === 0 ? err.message : 'Something went wrong. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setValues(EMPTY_FORM);
    setEmail('');
    setConsent(false);
    setTrap('');
    setErrors({});
    setGeneral(null);
    setThanks(null);
  }

  return (
    <div>
      <header className="border-b border-t-[3px] border-b-line border-t-danfo bg-night">
        <div className="mx-auto flex max-w-3xl items-center px-4 py-3">
          <Link to="/" className="font-display text-2xl leading-none text-chalk">
            Out<span className="text-danfo">Syde</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pb-16 pt-8">
        {thanks ? (
          <div role="status" className="rounded-2xl border border-palm/60 bg-raised p-8 text-center">
            <h1 className="font-display text-2xl">Thank you</h1>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted">{thanks}</p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button type="button" onClick={reset} className={secondaryButton + ' h-11'}>
                Submit another event
              </button>
              <Link to="/" className={primaryButton}>
                Back to events
              </Link>
            </div>
          </div>
        ) : (
          <>
            <h1 className="font-display text-3xl">Submit your event</h1>
            <p className="mt-2 max-w-xl text-sm text-muted">
              Running a party, concert, owambe or festival? Tell us about it. We check every event before it appears on the
              site, so it will not show up straight away.
            </p>

            <form onSubmit={onSubmit} noValidate className="mt-8 flex flex-col gap-5">
              {general && (
                <p role="alert" className="rounded-xl border border-pepper/60 bg-raised px-4 py-3 text-sm">
                  {general}
                </p>
              )}

              <EventFields values={values} errors={errors} set={set} />

              <Field
                name="submitterEmail"
                label="Your email"
                error={errors.submitterEmail}
                hint="So we can reach you if we have a question. We never show it on the site."
              >
                {(c) => (
                  <input
                    {...c}
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={inputClass}
                  />
                )}
              </Field>

              {/* Hidden from people and screen readers. Bots fill in every box they find. */}
              <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                <label>
                  Leave this empty
                  <input name="website" tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} />
                </label>
              </div>

              <div>
                <label className="flex items-start gap-3 text-sm">
                  <input
                    id="field-consent"
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    aria-invalid={Boolean(errors.consent)}
                    aria-describedby={errors.consent ? 'field-consent-note' : undefined}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-[#ffc61a]"
                  />
                  <span>I agree that OutSyde can use these details to list my event and to contact me about it.</span>
                </label>
                {errors.consent && (
                  <p id="field-consent-note" className="mt-1.5 text-sm text-pepper">
                    {errors.consent}
                  </p>
                )}
                                <p className="mt-2 text-sm text-muted">
                  See how we use your details in our{' '}
                  <Link to="/privacy" className="font-semibold text-chalk underline underline-offset-4">
                    Privacy Policy
                  </Link>
                  .
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button type="submit" disabled={busy} className={primaryButton}>
                  {busy ? 'Sending…' : 'Submit event'}
                </button>
                <Link to="/" className={secondaryButton + ' h-11'}>
                  Cancel
                </Link>
              </div>
            </form>
          </>
        )}
      </main>
    </div>
  );
}