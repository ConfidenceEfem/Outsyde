import { useState, type FormEvent } from 'react';
import { ApiRequestError } from '../api';
import { useAuth } from '../auth';
import { Field } from '../components/Field';
import { inputClass, primaryButton } from '../ui';

export function ChangePasswordPage() {
  const { api } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setDone(false);
    setGeneral(null);

    const found: Record<string, string> = {};
    if (!current) found.current = 'Enter your current password';
    if (next.length < 12) found.next = 'Use at least 12 characters';
    else if (next.length > 128) found.next = 'Use at most 128 characters';
    else if (next === current) found.next = 'Choose a different password';
    if (again !== next) found.again = 'The two passwords do not match';
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    try {
      await api('POST', '/auth/change-password', { currentPassword: current, newPassword: next });
      setDone(true);
      setCurrent('');
      setNext('');
      setAgain('');
    } catch (err) {
      if (err instanceof ApiRequestError && err.message === 'Current password is incorrect') {
        setErrors({ current: 'That is not your current password' });
      } else {
        setGeneral(err instanceof ApiRequestError ? err.message : 'Something went wrong. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-md">
      <h1 className="font-display text-2xl">Change password</h1>
      <p className="mt-2 text-sm text-muted">
        Use a long password you do not use anywhere else. Other devices signed in to this account will be signed out.
      </p>

      <form onSubmit={onSubmit} noValidate className="mt-6 flex flex-col gap-4">
        {done && (
          <p role="status" className="rounded-xl border border-palm/60 bg-raised px-4 py-3 text-sm">
            Password changed. Other devices have been signed out.
          </p>
        )}
        {general && (
          <p role="alert" className="rounded-xl border border-pepper/60 bg-raised px-4 py-3 text-sm">
            {general}
          </p>
        )}
        <Field name="current" label="Current password" error={errors.current}>
          {(c) => (
            <input {...c} type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className={inputClass} />
          )}
        </Field>
        <Field name="next" label="New password" error={errors.next} hint="At least 12 characters">
          {(c) => (
            <input {...c} type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className={inputClass} />
          )}
        </Field>
        <Field name="again" label="New password again" error={errors.again}>
          {(c) => (
            <input {...c} type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} className={inputClass} />
          )}
        </Field>
        <button type="submit" disabled={busy} className={primaryButton + ' self-start'}>
          {busy ? 'Saving…' : 'Change password'}
        </button>
      </form>
    </div>
  );
}