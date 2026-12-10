import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';

export function GuestButton({ to }: { to?: string }) {
  const { startGuest } = useAuth();
  const navigate = useNavigate();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function openWorkspace() {
    setPending(true);
    setError('');
    try {
      await startGuest();
      if (to) void navigate(to);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not open a guest workspace. Try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <button type="button" onClick={() => void openWorkspace()} disabled={pending}
        className="rounded-xl bg-forest px-5 py-2.5 text-sm font-semibold text-ivory hover:bg-forest-hover disabled:opacity-60">
        {pending ? 'Opening workspace…' : 'Continue as guest'}
      </button>
      {error && <p role="alert" className="mt-2 text-sm text-ink">{error}</p>}
    </div>
  );
}
