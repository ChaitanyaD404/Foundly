import { useState } from 'react';
import { Link } from 'react-router-dom';
import { scenarios, type Scenario } from '../assistant/scenarios';
import { BrandLogo } from '../components/BrandLogo';
import { AssistantView, RecoveryAssistant } from '../components/RecoveryAssistant';
import { useAuth } from '../context/useAuth';

const examples: { id: Scenario; label: string }[] = [
  { id: 'new', label: 'New report' },
  { id: 'match', label: 'Possible match' },
  { id: 'waiting', label: 'Waiting for handoff' },
];

export function AssistantPage() {
  const { user, authLoading } = useAuth();
  const [scenario, setScenario] = useState<Scenario>('match');
  return (
    <main className="min-h-screen bg-ivory text-ink">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4">
          <BrandLogo to="/" showTagline size="sm" />
          <Link className="text-sm font-semibold text-forest underline" to="/dashboard">Open workspace</Link>
        </div>
      </header>
      <div className="mx-auto max-w-3xl px-4 py-10 sm:py-16">
        <h1 className="font-display text-3xl font-semibold tracking-tight">Find your next step</h1>
        {authLoading ? <p role="status" className="mt-4">Checking sign-in…</p> : user ? (
          <div className="mt-6"><RecoveryAssistant /></div>
        ) : (
          <>
            <p className="mt-3 text-sm text-muted">Try the assistant with sample reports. Sign in to use your own workspace.</p>
            <fieldset className="mb-5 mt-6">
              <legend className="mb-2 text-sm font-semibold">Sample workspace</legend>
              <div className="flex flex-wrap gap-2">
                {examples.map(({ id, label }) => (
                  <button key={id} type="button" onClick={() => setScenario(id)} aria-pressed={scenario === id}
                    className={`rounded-lg border border-border-strong px-3 py-2 text-sm ${scenario === id ? 'bg-forest text-ivory' : 'bg-surface'}`}>
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>
            <AssistantView workspace={scenarios[scenario]} sample />
            <Link className="mt-5 inline-block text-sm font-semibold text-forest underline" to="/auth?next=/dashboard">Sign in for live reports</Link>
          </>
        )}
      </div>
    </main>
  );
}
