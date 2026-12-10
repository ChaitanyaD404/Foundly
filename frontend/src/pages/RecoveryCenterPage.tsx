import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  KeyRound,
  Lock,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { ItemImage } from '../components/ItemImage';
import { StatusPill } from '../components/StatusPill';
import { useAuth } from '../context/useAuth';

export const RecoveryCenterPage: React.FC = () => {
  const { user, authLoading, realRecoveries, advanceRealRecovery } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedId = searchParams.get('case');
  const [advancing, setAdvancing] = useState(false);

  if (authLoading) {
    return (
      <div className="rounded-2xl border border-border bg-surface p-10 text-center text-sm text-muted">
        Loading Recovery Center...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto rounded-2xl border border-border bg-surface p-8 text-center space-y-4">
        <div className="mx-auto h-11 w-11 rounded-xl bg-forest-soft text-forest flex items-center justify-center">
          <Lock className="h-5 w-5" />
        </div>
        <h2 className="font-display text-xl font-semibold text-ink">
          Sign in to manage recoveries
        </h2>
        <p className="text-sm text-muted leading-relaxed">
          Recovery Center tracks handoff tokens and confirmation milestones for
          your verified matches.
        </p>
        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/auth?mode=login&next=/recovery"
            className="rounded-xl bg-forest px-5 py-2.5 text-xs font-medium text-ivory hover:bg-forest-hover transition-colors"
          >
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  const activeCase =
    realRecoveries.find((r) => r.id === selectedId) ?? realRecoveries[0];
  const isComplete = activeCase?.currentStage === 'Reunited';

  const handleAdvance = async () => {
    if (!activeCase) return;
    setAdvancing(true);
    try {
      await advanceRealRecovery(activeCase.id, activeCase.currentStage);
    } finally {
      setAdvancing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-ink">
            Recovery Center
          </h2>
          <p className="mt-1 text-sm text-muted">
            Handoff coordination, token verification, and confirmed reunions for
            your verified matches.
          </p>
        </div>

        {realRecoveries.length > 1 && (
          <div className="flex flex-wrap items-center gap-2">
            {realRecoveries.map((rec) => (
              <button
                key={rec.id}
                type="button"
                onClick={() => setSearchParams({ case: rec.id })}
                className={`rounded-xl px-3.5 py-2 text-xs font-medium border transition-colors ${
                  rec.id === activeCase?.id
                    ? 'bg-forest text-ivory border-forest'
                    : 'bg-surface text-ink border-border hover:border-border-strong'
                }`}
              >
                {rec.itemTitle.split(' ').slice(0, 3).join(' ')}
              </button>
            ))}
          </div>
        )}
      </div>

      {activeCase ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <aside className="lg:col-span-4 rounded-2xl border border-border bg-surface p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                Recovery Case
              </span>
              <StatusPill status={activeCase.currentStage} />
            </div>

            <div className="flex items-center gap-4">
              {activeCase.itemImageUrl && (
                <ItemImage
                  src={activeCase.itemImageUrl}
                  alt={activeCase.itemTitle}
                  className="h-16 w-16 rounded-xl shrink-0"
                />
              )}
              <div className="min-w-0">
                <h3 className="font-display text-base font-semibold text-ink truncate">
                  {activeCase.itemTitle}
                </h3>
                <p className="text-xs text-muted mt-0.5">
                  Role:{' '}
                  {activeCase.viewerRole === 'lost_owner'
                    ? 'Item Owner'
                    : 'Finder / Custodian'}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-ivory/70 p-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Handoff Token
                </p>
                <p className="font-display text-lg font-semibold text-forest tracking-wide mt-0.5">
                  {activeCase.handoffCode}
                </p>
              </div>
              <KeyRound className="h-5 w-5 text-forest" />
            </div>

            <dl className="space-y-3 text-xs pt-2 border-t border-border">
              <div className="flex items-start justify-between gap-2">
                <dt className="text-muted flex items-center gap-1.5 shrink-0">
                  <MapPin className="h-3.5 w-3.5 text-forest" />
                  Meetup / Desk
                </dt>
                <dd className="font-medium text-ink text-right">
                  {activeCase.custodianLocation}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-forest" />
                  Owner Confirmed
                </dt>
                <dd className="font-medium text-ink">
                  {activeCase.ownerConfirmed ? 'Yes' : 'Pending'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-forest" />
                  Finder Confirmed
                </dt>
                <dd className="font-medium text-ink">
                  {activeCase.finderConfirmed ? 'Yes' : 'Pending'}
                </dd>
              </div>
            </dl>

            <div className="pt-2 border-t border-border">
              {!isComplete ? (
                <button
                  type="button"
                  disabled={advancing || (activeCase.viewerRole === 'lost_owner' ? activeCase.ownerConfirmed : activeCase.finderConfirmed)}
                  onClick={() => void handleAdvance()}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-forest px-4 py-2.5 text-xs font-medium text-ivory hover:bg-forest-hover disabled:opacity-60 transition-colors"
                >
                  {advancing ? 'Updating…' :
                    (activeCase.viewerRole === 'lost_owner' ? activeCase.ownerConfirmed : activeCase.finderConfirmed)
                      ? 'Waiting for the other participant'
                      : activeCase.currentStage === 'Handoff Ready' ? 'Confirm item changed hands' : 'Confirm ready for handoff'}
                  <ArrowRight className="h-3.5 w-3.5 text-lime" />
                </button>
              ) : (
                <div className="rounded-xl bg-forest-soft border border-forest/20 p-3 text-center text-xs font-medium text-forest">
                  Item reunited and case closed.
                </div>
              )}
            </div>
          </aside>

          <section className="lg:col-span-8 rounded-2xl border border-border bg-surface p-6 sm:p-8">
            <div className="flex items-center justify-between pb-5 border-b border-border">
              <div>
                <h3 className="font-display text-base font-semibold text-ink">
                  Recovery Timeline
                </h3>
                <p className="text-xs text-muted mt-0.5">
                  Persisted handoff milestones scoped to match participants.
                </p>
              </div>
            </div>

            <ol className="mt-6 space-y-0">
              {activeCase.steps.map((step, index) => {
                const isLast = index === activeCase.steps.length - 1;
                const isCompleted = step.status === 'completed';
                const isActive = step.status === 'active';

                return (
                  <li key={step.id} className="relative flex gap-4 pb-7">
                    {!isLast && (
                      <span
                        aria-hidden="true"
                        className={`absolute left-[13px] top-7 bottom-0 w-px ${
                          isCompleted ? 'bg-forest' : 'bg-border'
                        }`}
                      />
                    )}

                    <div className="relative z-10 mt-0.5 shrink-0">
                      {isCompleted ? (
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-forest text-lime">
                          <Check className="h-3.5 w-3.5" />
                        </span>
                      ) : isActive ? (
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-lime border-2 border-forest text-ink">
                          <Clock className="h-3.5 w-3.5" />
                        </span>
                      ) : (
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-ivory border border-border-strong text-muted text-xs font-medium">
                          {index + 1}
                        </span>
                      )}
                    </div>

                    <div
                      className={`flex-1 rounded-xl border p-4 ${
                        isActive
                          ? 'border-forest/40 bg-forest-soft/35'
                          : 'border-border bg-ivory/40'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-display text-sm font-semibold text-ink">
                          {step.title}
                        </h4>
                        <div className="flex items-center gap-2">
                          <span className="rounded-md bg-surface border border-border px-2 py-0.5 text-[11px] font-medium text-forest">
                            {step.actor}
                          </span>
                          <span className="text-[11px] text-muted">
                            {step.timestamp}
                          </span>
                        </div>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-muted">
                        {step.description}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-surface p-12 text-center space-y-3">
          <p className="text-sm font-semibold text-ink">
            No active recovery cases yet
          </p>
          <p className="text-xs text-muted">
            Verify a match in Match Center to initiate a recovery timeline.
          </p>
          <Link
            to="/matches"
            className="inline-flex items-center gap-1.5 rounded-xl bg-forest px-4 py-2 text-xs font-medium text-ivory hover:bg-forest-hover transition-colors"
          >
            Go to Match Center
          </Link>
        </div>
      )}
    </div>
  );
};
