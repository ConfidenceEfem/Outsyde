import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { ApiRequestError } from '../api';
import { useAuth } from '../auth';
import { Field } from '../components/Field';
import { inputClass, primaryButton } from '../ui';

/** After signing in, go back to where the person was heading, but only inside the admin area */
export function safeNext(state: unknown): string {
  const from = (state as { from?: unknown } | null)?.from;
  if (
    typeof from === 'string' &&
    from.startsWith('/admin') &&
    !from.startsWith('/admin/login') &&
    !from.includes('//') &&
    !from.includes('\\')
  ) {
    return from;
  }
  return '/admin';
}

function messageFor(err: unknown): string {
  if (err instanceof ApiRequestError) {
    if (err.status === 401) return 'That email and password do not match.';
    if (err.status === 429) return 'Too many attempts. Wait a few minutes and try again.';
    if (err.status === 0) return err.message;
  }
  return 'Something went wrong. Please try again.';
}

export function LoginPage() {
  const { status, signIn } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (status === 'signedIn') return <Navigate to={safeNext(location.state)} replace />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signIn(email.trim(), password);
    } catch (err) {
      setError(messageFor(err));
      setPassword('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-4 py-10">
      <Link to="/" className="mb-8 font-display text-4xl leading-none text-chalk">
        Out<span className="text-danfo">Syde</span>
      </Link>
      <h1 className="font-display text-2xl">Admin sign in</h1>

      <form onSubmit={onSubmit} noValidate className="mt-6 flex flex-col gap-4">
        {error && (
          <p role="alert" className="rounded-xl border border-pepper/60 bg-raised px-4 py-3 text-sm text-chalk">
            {error}
          </p>
        )}
        <Field name="email" label="Email">
          {(c) => (
            <input
              {...c}
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass}
            />
          )}
        </Field>
        <Field name="password" label="Password">
          {(c) => (
            <input
              {...c}
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
            />
          )}
        </Field>
        <button type="submit" disabled={busy} className={primaryButton}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </main>
  );
}