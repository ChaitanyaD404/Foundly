import { GuestButton } from '../components/GuestButton';
import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FilePlus2,
  GitCompare,
  Lock,
  MapPin,
  Route,
  Search,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ItemImage } from '../components/ItemImage';
import { RecoveryAssistant } from '../components/RecoveryAssistant';
import { ScoreBadge } from '../components/ScoreBadge';
import { StatusPill } from '../components/StatusPill';
import { useAuth } from '../context/useAuth';
import type { ItemStatus } from '../types/foundly';

export const DashboardPage: React.FC = () => {
  const {
    user,
    authLoading,
    privateReports,
    realMatches,
    realRecoveries,
  } = useAuth();
  const [filterType, setFilterType] = useState<'all' | 'lost' | 'found'>('all');

  if (authLoading) {
    return (
      <div className="rounded-2xl border border-border bg-surface p-10 text-center text-sm text-muted">
        Loading workspace...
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
          Open your recovery workspace
        </h2>
        <p className="text-sm text-muted leading-relaxed">
          Your dashboard displays only your real reports, matches, and recovery
          timelines. Want to see how matching works first? View the sample
          preview on the home page.
        </p>
        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
          <GuestButton />
          <Link
            to="/auth?mode=login&next=/dashboard"
            className="rounded-xl bg-forest px-5 py-2.5 text-xs font-medium text-ivory hover:bg-forest-hover transition-colors"
          >
            Sign in
          </Link>
          <Link
            to="/auth?mode=register&next=/dashboard"
            className="rounded-xl border border-border-strong bg-surface px-5 py-2.5 text-xs font-medium text-ink hover:bg-ivory transition-colors"
          >
            Create account
          </Link>
          <Link
            to="/#match-preview"
            className="text-xs font-semibold text-forest hover:text-forest-hover px-2 py-2"
          >
            View Sample Preview →
          </Link>
        </div>
      </div>
    );
  }

  const pendingMatches = realMatches.filter(
    (m) => m.status === 'Pending Verification'
  );
  const activeRecoveries = realRecoveries.filter(
    (r) => r.currentStage !== 'Reunited'
  );
  const reunitedCount = privateReports.filter(
    (r) => r.status === 'Reunited'
  ).length;

  const filteredItems =
    filterType === 'all'
      ? privateReports
      : privateReports.filter((i) => i.type === filterType);

  const stats = [
    {
      label: 'My Reports',
      value: privateReports.length,
      note: 'Persisted in your account',
      icon: Search,
    },
    {
      label: 'Pending Matches',
      value: pendingMatches.length,
      note: 'Awaiting verification',
      icon: GitCompare,
    },
    {
      label: 'Active Recoveries',
      value: activeRecoveries.length,
      note: 'Handoffs in progress',
      icon: Route,
    },
    {
      label: 'Reunited Items',
      value: reunitedCount,
      note: 'Completed cases',
      icon: CheckCircle2,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Top Action Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-ink">
              Recovery Workspace
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-forest/25 bg-forest-soft px-2.5 py-0.5 text-[11px] font-medium text-forest">
              {user.name}
            </span>
          </div>
          <p className="mt-1 text-sm text-muted">
            Your reports, photo-assisted matches, and active recovery
            handoffs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            to="/report?type=lost"
            className="inline-flex items-center gap-1.5 rounded-xl bg-forest px-4 py-2.5 text-xs font-medium text-ivory hover:bg-forest-hover transition-colors whitespace-nowrap"
          >
            <FilePlus2 className="h-3.5 w-3.5 text-lime shrink-0" />
            Report Lost
          </Link>
          <Link
            to="/report?type=found"
            className="inline-flex items-center gap-1.5 rounded-xl border border-border-strong bg-surface px-4 py-2.5 text-xs font-medium text-ink hover:bg-ivory transition-colors whitespace-nowrap"
          >
            Report Found
          </Link>
        </div>
      </div>

      <RecoveryAssistant />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map(({ label, value, note, icon: Icon }) => {
          const isPendingMatches = label === 'Pending Matches';
          const cardContent = (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted">{label}</span>
                <span className="h-8 w-8 rounded-lg bg-ivory border border-border flex items-center justify-center text-forest shrink-0">
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-4">
                <p className="font-display text-2xl sm:text-3xl font-semibold text-ink tabular-nums">
                  {value}
                </p>
                <p className="mt-1 text-[11px] text-muted flex items-center justify-between gap-1">
                  <span>{note}</span>
                  {isPendingMatches && (
                    <span className="font-semibold text-forest inline-flex items-center gap-0.5">
                      Open <ArrowRight className="h-3 w-3" />
                    </span>
                  )}
                </p>
              </div>
            </>
          );

          if (isPendingMatches) {
            return (
              <Link
                key={label}
                to="/matches"
                aria-label={`Pending Matches (${value}): Open Match Center queue`}
                className="rounded-2xl border border-border bg-surface p-5 flex flex-col justify-between hover:border-forest/40 hover:bg-forest-soft/25 focus-visible:outline-2 focus-visible:outline-forest transition-colors"
              >
                {cardContent}
              </Link>
            );
          }

          return (
            <div
              key={label}
              className="rounded-2xl border border-border bg-surface p-5 flex flex-col justify-between"
            >
              {cardContent}
            </div>
          );
        })}
      </div>

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* My Recent Reports */}
        <section className="lg:col-span-7 rounded-2xl border border-border bg-surface overflow-hidden">
          <div className="px-5 py-4 border-b border-border flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-ink">
                My Recent Reports
              </h3>
              <p className="text-xs text-muted">
                Private lost &amp; found records
              </p>
            </div>

            <div className="inline-flex rounded-lg border border-border bg-ivory p-0.5">
              {(['all', 'lost', 'found'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilterType(tab)}
                  className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                    filterType === tab
                      ? 'bg-forest text-ivory'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {filteredItems.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm font-medium text-ink">No reports yet</p>
              <p className="text-xs text-muted">
                Submit a lost or found report to start matching.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {filteredItems.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  className="p-4 sm:px-5 flex items-center gap-4 hover:bg-ivory/50 transition-colors"
                >
                  {item.imageUrl && (
                    <ItemImage
                      src={item.imageUrl}
                      alt={item.title}
                      className="h-14 w-14 rounded-xl shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start sm:items-center gap-2 flex-wrap">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider shrink-0 ${
                          item.type === 'lost'
                            ? 'bg-ivory text-ink border border-border-strong'
                            : 'bg-forest-soft text-forest'
                        }`}
                      >
                        {item.type}
                      </span>
                      <h4 className="text-sm font-semibold text-ink line-clamp-2 sm:truncate">
                        {item.title}
                      </h4>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                      <span className="inline-flex items-center gap-1 truncate">
                        <MapPin className="h-3 w-3 text-forest shrink-0" />
                        {item.location}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 shrink-0" />
                        {item.dateTime}
                      </span>
                    </div>
                  </div>
                  <div className="shrink-0 hidden sm:block">
                    <StatusPill status={item.status as ItemStatus} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Right Column: Potential Matches & Recovery Activity */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-2xl border border-border bg-surface overflow-hidden">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-semibold text-ink">
                  Potential Matches
                </h3>
                <p className="text-xs text-muted">
                  Real opposite-type candidates
                </p>
              </div>
              <Link
                to="/matches"
                className="text-xs font-semibold text-forest hover:text-forest-hover inline-flex items-center gap-1"
              >
                Review all
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {realMatches.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted">
                No matches detected yet. Matches appear automatically when
                another member files a compatible opposite-type report.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {realMatches.slice(0, 3).map((match) => (
                  <Link
                    key={match.id}
                    to={`/matches?match=${match.id}`}
                    className="block p-4 sm:px-5 hover:bg-ivory/60 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <ScoreBadge score={match.score.overall} compact />
                      <StatusPill status={match.status} />
                    </div>
                    <p className="text-sm font-semibold text-ink line-clamp-2 sm:truncate">
                      {match.lostReport.title}
                    </p>
                    <p className="text-xs text-muted mt-0.5 line-clamp-2 sm:truncate">
                      Matched with: {match.foundReport.title} ·{' '}
                      {match.distanceLabel}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-border bg-surface overflow-hidden">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-semibold text-ink">
                  Recovery Activity
                </h3>
                <p className="text-xs text-muted">
                  Active handoff timelines
                </p>
              </div>
              <Link
                to="/recovery"
                className="text-xs font-semibold text-forest hover:text-forest-hover inline-flex items-center gap-1"
              >
                Timeline
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {realRecoveries.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted">
                Verify a match in Match Center to start a recovery timeline.
              </div>
            ) : (
              <div className="p-5 space-y-4">
                {realRecoveries.slice(0, 2).map((rec) => {
                  const activeStep =
                    rec.steps.find((s) => s.status === 'active') ??
                    rec.steps[rec.steps.length - 1];
                  return (
                    <Link
                      key={rec.id}
                      to="/recovery"
                      className="block rounded-xl border border-border bg-ivory/60 p-3.5 hover:border-border-strong transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-ink truncate">
                          {rec.itemTitle}
                        </span>
                        <StatusPill status={rec.currentStage} />
                      </div>
                      {activeStep && (
                        <p className="mt-1.5 text-xs text-muted leading-relaxed">
                          <span className="font-medium text-forest">
                            {activeStep.actor}:
                          </span>{' '}
                          {activeStep.title}
                        </p>
                      )}
                      <div className="mt-2 flex items-center justify-between text-[11px] text-muted">
                        <span>Code: {rec.handoffCode}</span>
                        <span>{rec.currentStage}</span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
