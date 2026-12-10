import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Compass,
  Lock,
  MapPin,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { ItemImage } from '../components/ItemImage';
import { ScoreBadge } from '../components/ScoreBadge';
import { StatusPill } from '../components/StatusPill';
import { useAuth } from '../context/AuthContext';

export const MatchCenterPage: React.FC = () => {
  const {
    user,
    authLoading,
    realMatches,
    verifyRealMatch,
    dismissRealMatch,
  } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [verificationNote, setVerificationNote] = useState('');
  const [justVerifiedId, setJustVerifiedId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const sortedMatches = useMemo(
    () => [...realMatches].sort((a, b) => b.score.overall - a.score.overall),
    [realMatches]
  );

  if (authLoading) {
    return (
      <div className="rounded-2xl border border-border bg-surface p-10 text-center text-sm text-muted">
        Loading Match Center...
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
          Sign in to review your matches
        </h2>
        <p className="text-sm text-muted leading-relaxed">
          Match Center compares your real reports against opposite-type reports
          from other members without exposing personal contact info.
        </p>
        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/auth?mode=login&next=/matches"
            className="rounded-xl bg-forest px-5 py-2.5 text-xs font-medium text-ivory hover:bg-forest-hover transition-colors"
          >
            Sign in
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

  const requestedMatchId = searchParams.get('match');
  const matchedByParam = requestedMatchId
    ? sortedMatches.find((m) => m.id === requestedMatchId)
    : undefined;
  const isUnknownMatchId = Boolean(
    requestedMatchId && !matchedByParam && sortedMatches.length > 0
  );

  const selectedMatch = matchedByParam ?? sortedMatches[0];

  const handleSelectMatch = (matchId: string) => {
    setSearchParams({ match: matchId });
    setJustVerifiedId(null);
    setActionError(null);
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMatch) return;
    setActionError(null);
    setSubmitting(true);
    try {
      await verifyRealMatch(selectedMatch.id, verificationNote);
      setJustVerifiedId(selectedMatch.id);
      setVerificationNote('');
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to verify match.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDismiss = async (matchId: string) => {
    setActionError(null);
    try {
      await dismissRealMatch(matchId);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to dismiss match.'
      );
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl sm:text-2xl font-semibold text-ink">
          Match Center
        </h2>
        <p className="mt-1 text-sm text-muted">
          Deterministic matches between your reports and opposite-type reports
          from other members.
        </p>
      </div>

      {sortedMatches.length === 0 ? (
        <div className="rounded-2xl border border-border bg-surface p-12 text-center space-y-3">
          <p className="text-sm font-semibold text-ink">
            No match candidates yet
          </p>
          <p className="text-xs text-muted max-w-md mx-auto">
            When another member submits a compatible lost or found report, it
            will appear here with a transparent score breakdown.
          </p>
          <Link
            to="/report"
            className="inline-flex items-center gap-1.5 rounded-xl bg-forest px-4 py-2 text-xs font-medium text-ivory hover:bg-forest-hover transition-colors"
          >
            Submit a Report
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Candidate Queue */}
          <aside className="lg:col-span-4 rounded-2xl border border-border bg-surface overflow-hidden">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-ink">
                Candidate Pairs ({sortedMatches.length})
              </h3>
              <span className="text-[11px] font-medium text-muted">
                Sorted by score
              </span>
            </div>

            <div className="divide-y divide-border">
              {sortedMatches.map((match) => {
                const isSelected = match.id === selectedMatch?.id;
                return (
                  <button
                    key={match.id}
                    type="button"
                    onClick={() => handleSelectMatch(match.id)}
                    className={`w-full text-left p-4 transition-colors ${
                      isSelected
                        ? 'bg-forest-soft/60 border-l-4 border-l-forest'
                        : 'hover:bg-ivory/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <ScoreBadge score={match.score.overall} compact />
                      <StatusPill status={match.status} />
                    </div>
                    <p className="text-sm font-semibold text-ink truncate">
                      {match.lostReport.title}
                    </p>
                    <p className="text-xs text-muted mt-1">
                      {match.distanceLabel} · {match.timeDeltaLabel}
                    </p>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Comparison & Verification Workspace */}
          <section className="lg:col-span-8 space-y-6">
            {isUnknownMatchId && selectedMatch && (
              <div
                role="status"
                className="rounded-2xl border border-border-strong bg-ivory p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="h-4 w-4 text-forest shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-ink">
                      Match &ldquo;{requestedMatchId}&rdquo; was not found.
                    </p>
                    <p className="text-xs text-muted mt-0.5">
                      Showing the top-ranked candidate ({selectedMatch.id})
                      instead.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setSearchParams(
                      { match: selectedMatch.id },
                      { replace: true }
                    )
                  }
                  className="self-start sm:self-center rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-ivory transition-colors shrink-0"
                >
                  Use {selectedMatch.id}
                </button>
              </div>
            )}

            {actionError && (
              <div
                role="alert"
                className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-900"
              >
                {actionError}
              </div>
            )}

            {justVerifiedId === selectedMatch?.id && (
              <div className="rounded-2xl border border-forest/25 bg-forest-soft p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="h-5 w-5 text-forest shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      Verification recorded &amp; recovery initiated
                    </p>
                    <p className="text-xs text-muted mt-0.5">
                      A recovery timeline is now open in Recovery Center.
                    </p>
                  </div>
                </div>
                <Link
                  to="/recovery"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-forest px-4 py-2 text-xs font-medium text-ivory hover:bg-forest-hover transition-colors shrink-0"
                >
                  Open Recovery Center
                  <ArrowRight className="h-3.5 w-3.5 text-lime" />
                </Link>
              </div>
            )}

            {selectedMatch && (
              <>
                <div className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border">
                    <div className="flex items-center gap-2.5">
                      <ScoreBadge score={selectedMatch.score.overall} />
                      <StatusPill status={selectedMatch.status} />
                    </div>
                    <span className="text-xs text-muted flex items-center gap-1.5">
                      <Compass className="h-3.5 w-3.5 text-forest" />
                      {selectedMatch.distanceLabel} ·{' '}
                      {selectedMatch.timeDeltaLabel}
                    </span>
                  </div>

                  <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-5">
                    {[
                      {
                        label: 'Lost Report',
                        item: selectedMatch.lostReport,
                        accent: false,
                      },
                      {
                        label: 'Found Report',
                        item: selectedMatch.foundReport,
                        accent: true,
                      },
                    ].map(({ label, item, accent }) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-border bg-ivory/40 p-4 flex flex-col"
                      >
                        <div className="flex items-center justify-between mb-3">
                          <span
                            className={`text-[11px] font-semibold uppercase tracking-wider ${
                              accent ? 'text-forest' : 'text-muted'
                            }`}
                          >
                            {label}
                          </span>
                          <span className="text-[11px] text-muted">
                            {item.id}
                          </span>
                        </div>

                        <ItemImage
                          src={item.imageUrl || ''}
                          alt={item.title}
                          className="w-full h-48 rounded-lg"
                        />

                        <h4 className="mt-3.5 font-display text-base font-semibold text-ink">
                          {item.title}
                        </h4>

                        <dl className="mt-3 space-y-2 text-xs">
                          <div className="flex justify-between gap-2">
                            <dt className="text-muted">Brand / Model</dt>
                            <dd className="font-medium text-ink text-right">
                              {item.brandModel}
                            </dd>
                          </div>
                          <div className="flex justify-between gap-2">
                            <dt className="text-muted">Color</dt>
                            <dd className="font-medium text-ink text-right">
                              {item.color}
                            </dd>
                          </div>
                          <div className="flex items-start justify-between gap-2">
                            <dt className="text-muted shrink-0 flex items-center gap-1">
                              <MapPin className="h-3 w-3 text-forest" />
                              Location
                            </dt>
                            <dd className="font-medium text-ink text-right">
                              {item.location}
                            </dd>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <dt className="text-muted flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              Reported
                            </dt>
                            <dd className="font-medium text-ink">
                              {item.dateTime}
                            </dd>
                          </div>
                        </dl>

                        <div className="mt-3 pt-3 border-t border-border">
                          <p className="text-[11px] font-semibold text-muted uppercase tracking-wider mb-1">
                            Distinguishing Marks
                          </p>
                          <p className="text-xs text-ink/90 leading-relaxed">
                            {item.distinguishingMarks}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Score Breakdown & Verification */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="rounded-2xl border border-border bg-surface p-5 sm:p-6 space-y-4">
                    <h3 className="font-display text-base font-semibold text-ink">
                      Match Score Breakdown
                    </h3>
                    <div className="space-y-3">
                      {[
                        {
                          label: 'Category Match',
                          val: selectedMatch.score.category,
                        },
                        {
                          label: 'Text & Attributes',
                          val: selectedMatch.score.text,
                        },
                        {
                          label: 'Location Overlap',
                          val: selectedMatch.score.location,
                        },
                        {
                          label: 'Time Proximity',
                          val: selectedMatch.score.time,
                        },
                        ...(selectedMatch.score.image == null ? [] : [{ label: 'Photo similarity', val: selectedMatch.score.image }]),
                      ].map((row) => (
                        <div key={row.label}>
                          <div className="flex justify-between text-xs mb-1">
                            <span className="text-muted font-medium">
                              {row.label}
                            </span>
                            <span className="font-semibold text-ink tabular-nums">
                              {row.val}%
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-ivory border border-border overflow-hidden">
                            <motion.div
                              key={`${selectedMatch.id}-${row.label}`}
                              initial={{ width: 0 }}
                              animate={{ width: `${row.val}%` }}
                              transition={{ duration: 0.4 }}
                              className="h-full rounded-full bg-forest"
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="pt-3 border-t border-border space-y-1.5">
                      {selectedMatch.highlights.map((h) => (
                        <p
                          key={h}
                          className="flex items-start gap-2 text-xs text-ink/90"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-forest shrink-0 mt-0.5" />
                          <span>{h}</span>
                        </p>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-border bg-surface p-5 sm:p-6 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <ShieldCheck className="h-4 w-4 text-forest" />
                        <h3 className="font-display text-base font-semibold text-ink">
                          Ownership Verification
                        </h3>
                      </div>
                      <p className="text-xs text-muted leading-relaxed">
                        {selectedMatch.ownershipQuestion ||
                          'The finder did not set an ownership question on this report.'}
                      </p>
                    </div>

                    {selectedMatch.status === 'Pending Verification' &&
                     selectedMatch.viewerRole === 'lost_owner' && selectedMatch.ownershipQuestion ? (
                      <form onSubmit={handleVerify} className="mt-4 space-y-3">
                        <div>
                          <label
                            htmlFor="verify-note"
                            className="block text-xs font-semibold text-ink mb-1"
                          >
                            Your answer
                          </label>
                          <input
                            id="verify-note"
                            type="text"
                            required
                            minLength={2}
                            maxLength={160}
                            value={verificationNote}
                            onChange={(e) => setVerificationNote(e.target.value)}
                            placeholder="Enter the answer only"
                            className="w-full rounded-xl border border-border-strong bg-ivory/40 px-3.5 py-2 text-xs text-ink placeholder:text-muted/70 focus:bg-surface focus:border-forest outline-none"
                          />
                        </div>
                        <div className="flex items-center gap-2.5">
                          <button
                            type="submit"
                            disabled={submitting}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-forest px-4 py-2.5 text-xs font-medium text-ivory hover:bg-forest-hover disabled:opacity-60 transition-colors"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-lime" />
                            {submitting
                              ? 'Verifying...'
                              : 'Verify & Start Recovery'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDismiss(selectedMatch.id)}
                            className="inline-flex items-center justify-center gap-1 rounded-xl border border-border-strong bg-surface px-3.5 py-2.5 text-xs font-medium text-muted hover:text-ink transition-colors"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Dismiss
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="mt-5 pt-4 border-t border-border flex items-center justify-between">
                        <StatusPill status={selectedMatch.status} />
                        {selectedMatch.status === 'Pending Verification' && selectedMatch.viewerRole === 'found_reporter' && (
                          <button type="button" onClick={() => void handleDismiss(selectedMatch.id)} className="text-xs text-forest">
                            Dismiss
                          </button>
                        )}
                        {selectedMatch.status === 'Verified' && (
                          <Link
                            to="/recovery"
                            className="text-xs font-semibold text-forest hover:text-forest-hover"
                          >
                            View Recovery Timeline →
                          </Link>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
