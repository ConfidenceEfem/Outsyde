import { EventsBrowser } from './EventsBrowser';
import { useEvents } from './hooks/useEvents';

export default function App() {
  const { state, retry } = useEvents();
  return <EventsBrowser state={state} onRetry={retry} />;
}