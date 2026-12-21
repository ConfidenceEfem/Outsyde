import { Link } from 'react-router';

export function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4 text-center">
      <p className="font-display text-6xl text-danfo">404</p>
      <h1 className="mt-2 font-display text-2xl">Nothing here</h1>
      <p className="mt-2 text-sm text-muted">That page does not exist, or it has moved.</p>
      <Link to="/" className="mt-6 rounded-full bg-danfo px-5 py-2.5 text-sm font-bold text-ink">
        See what is on
      </Link>
    </main>
  );
}