import { useState } from 'react';
import { ArrowRight, SearchCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { advise, type AssistantWorkspace } from '../assistant/recoveryAssistant';
import { useAuth } from '../context/useAuth';

const prompts = ['I lost an item', 'I found an item', 'Check my matches', 'Check my recovery'];

export function RecoveryAssistant() {
  const { privateReports, realMatches, realRecoveries, refreshWorkspace } = useAuth();
  return <AssistantView workspace={{ reports: privateReports, matches: realMatches, recoveries: realRecoveries }}
    onAsk={() => void refreshWorkspace()} />;
}

export function AssistantView({ workspace, onAsk, sample = false }: {
  workspace: AssistantWorkspace;
  onAsk?: () => void;
  sample?: boolean;
}) {
  const [question, setQuestion] = useState('');
  const [asked, setAsked] = useState('');
  const advice = advise(workspace, asked);

  function ask(text: string) {
    setAsked(text.trim());
    onAsk?.();
  }

  return (
    <section aria-labelledby="assistant-title" className="rounded-2xl border border-forest/25 bg-surface px-5 py-5 sm:px-6">
      <div className="flex items-center gap-3">
        <span className="rounded-lg bg-forest-soft p-2 text-forest"><SearchCheck size={20} aria-hidden="true" /></span>
        <div>
          <h3 id="assistant-title" className="font-display text-lg font-semibold text-ink">Foundly Assistant</h3>
          <p className="text-xs text-muted">Ask about reporting, matching, or your next handoff step.</p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {prompts.map(prompt => (
          <button key={prompt} type="button" onClick={() => ask(prompt)} aria-pressed={asked === prompt}
            className="rounded-lg border border-border-strong px-3 py-2 text-xs font-medium text-ink hover:bg-forest-soft">
            {prompt}
          </button>
        ))}
      </div>
      <form className="mt-3 flex gap-2" onSubmit={event => { event.preventDefault(); ask(question); }}>
        <label className="sr-only" htmlFor="recovery-question">Ask Foundly Assistant</label>
        <input id="recovery-question" maxLength={160} value={question} onChange={event => setQuestion(event.target.value)}
          className="min-w-0 flex-1 rounded-lg border border-border-strong bg-ivory px-3 py-2 text-sm" placeholder="What should I do next?" />
        <button type="submit" className="rounded-lg bg-forest px-4 py-2 text-sm font-semibold text-ivory">Ask</button>
      </form>
      <div aria-live="polite" className="mt-4 rounded-xl border border-border bg-ivory p-4">
        <p className="text-sm font-semibold text-ink">{advice.title}</p>
        <p className="mt-1 text-sm leading-relaxed text-muted">{advice.explanation}</p>
        {advice.action && sample && <p className="mt-3 text-sm font-semibold text-forest">Suggested action: {advice.action.label}</p>}
        {advice.action && !sample && <Link to={advice.action.to} className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-forest underline">
          {advice.action.label}<ArrowRight size={14} aria-hidden="true" />
        </Link>}
      </div>
    </section>
  );
}
