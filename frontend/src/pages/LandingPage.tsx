import { handleTabKeys } from '../components/keyboardTabs';
import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Compass,
  Eye,
  MapPin,
  Route,
  ShieldCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { BrandLogo } from '../components/BrandLogo';
import { ItemImage } from '../components/ItemImage';
import { DemoBadge } from '../components/StatusPill';
import { ScoreBadge as MatchScorePill } from '../components/ScoreBadge';
import { useAuth } from '../context/useAuth';
import { useFoundly } from '../context/useFoundly';

const FEATURES = [
  {
    icon: Eye,
    title: 'Photo reports and match scoring',
    description:
      'Add a photo and describe the item. Foundly compares photos, report details, category, location, and incident time.',
  },
  {
    icon: ShieldCheck,
    title: 'Private match review',
    description:
      'Only the members involved can review a candidate match. Their email addresses stay private.',
  },
  {
    icon: Route,
    title: 'Recovery tracking',
    description:
      'Review a candidate match and track the recovery through its handoff steps.',
  },
];

export const LandingPage: React.FC = () => {
  const { items, matches } = useFoundly();
  const { user, logout } = useAuth();
  const [selectedMatchIdx, setSelectedMatchIdx] = useState(0);

  const previewMatches = [...matches]
    .sort((a, b) => b.score.overall - a.score.overall)
    .slice(0, 3);
  const activeMatch = previewMatches[selectedMatchIdx] ?? previewMatches[0];
  const lostItem = items.find((i) => i.id === activeMatch?.lostItemId);
  const foundItem = items.find((i) => i.id === activeMatch?.foundItemId);

  return (
    <div className="min-h-screen bg-ivory text-ink flex flex-col">
      {/* Sticky Navigation */}
      <header className="sticky top-0 z-40 bg-ivory/90 backdrop-blur-sm border-b border-border">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <BrandLogo to="/" />

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-muted"
          >
            <a
              href="#match-preview"
              className="hover:text-ink transition-colors"
            >
              Sample Preview
            </a>
            <a href="#features" className="hover:text-ink transition-colors">
              How It Works
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            {user ? (
              <>
                <Link
                  to="/my-reports"
                  className="hidden sm:inline-flex items-center rounded-lg border border-border-strong bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:bg-ivory transition-colors"
                >
                  My Reports
                </Link>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="hidden sm:inline-flex items-center rounded-lg border border-border-strong bg-surface px-3.5 py-2 text-xs font-medium text-muted hover:text-ink transition-colors"
                >
                  Sign out
                </button>
              </>
            ) : (
              <Link
                to="/auth?mode=login"
                className="inline-flex items-center whitespace-nowrap rounded-lg border border-border-strong bg-surface px-3 py-2 text-xs font-medium text-ink hover:bg-canvas"
              >
                Sign in
              </Link>
            )}
            <Link
              to="/dashboard"
              className="hidden sm:inline-flex items-center rounded-lg border border-border-strong bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:bg-ivory transition-colors"
            >
              Open Workspace
            </Link>
            <Link
              to="/report"
              className="inline-flex items-center gap-1.5 rounded-lg bg-forest px-4 py-2 text-xs font-medium text-ivory hover:bg-forest-hover transition-colors"
            >
              Report an Item
              <ArrowRight className="h-3.5 w-3.5 text-lime" />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="max-w-6xl mx-auto px-4 sm:px-8 pt-8 pb-12 sm:pt-16 sm:pb-20">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-3xl"
          >
            <div className="mb-4">
              <DemoBadge label="Lost. Matched. Reunited." />
            </div>

            <h1 className="font-display text-3xl sm:text-5xl lg:text-[56px] font-semibold text-ink leading-[1.08] tracking-tight">
              What&apos;s lost doesn&apos;t have to stay lost.
            </h1>

            <p className="mt-4 text-base sm:text-lg text-muted leading-relaxed max-w-2xl">
              Report a lost or found item with a photo, then review possible matches based on
              item details, location, and time.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                to="/report?type=lost"
                className="inline-flex items-center gap-2 rounded-xl bg-forest px-5 py-2.5 sm:py-3 text-sm font-medium text-ivory hover:bg-forest-hover transition-colors"
              >
                Report Lost Item
                <ArrowRight className="h-4 w-4 text-lime" />
              </Link>
              <Link
                to="/report?type=found"
                className="inline-flex items-center gap-2 rounded-xl border border-border-strong bg-surface px-5 py-2.5 sm:py-3 text-sm font-medium text-ink hover:bg-ivory transition-colors"
              >
                Report Found Item
              </Link>
              <Link
                to="/assistant"
                className="inline-flex items-center gap-1.5 px-2 py-2.5 text-sm font-medium text-forest hover:text-forest-hover transition-colors"
              >
                Try Foundly Assistant →
              </Link>
            </div>
          </motion.div>

          {/* Interactive Match Preview */}
          {activeMatch && lostItem && foundItem && (
            <motion.div
              id="match-preview"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.12 }}
              className="mt-8 sm:mt-12 rounded-2xl border border-border bg-surface shadow-sm overflow-hidden"
            >
              <div className="px-5 sm:px-7 py-4 border-b border-border bg-ivory/60 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Interactive Match Preview
                  </span>
                  <DemoBadge label="Sample Case" />
                </div>

                <div
                  className="flex flex-wrap items-center gap-1.5"
                  role="tablist" onKeyDown={handleTabKeys}
                  aria-label="Sample match scenarios"
                >
                  {previewMatches.map((m, idx) => {
                    const item = items.find((i) => i.id === m.lostItemId);
                    const isSelected = idx === selectedMatchIdx;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        role="tab"
                        aria-selected={isSelected} tabIndex={isSelected ? 0 : -1}
                        onClick={() => setSelectedMatchIdx(idx)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${isSelected
                          ? 'bg-forest text-ivory'
                          : 'bg-surface border border-border text-muted hover:text-ink'
                          }`}
                      >
                        {item?.title.split(' ').slice(0, 2).join(' ')}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-5 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Side-by-side Lost & Found */}
                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-border bg-ivory/50 p-4">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                        Lost Report
                      </span>
                      <span className="text-[11px] font-medium text-muted">
                        {lostItem.id}
                      </span>
                    </div>
                    <ItemImage
                      src={lostItem.imageUrl}
                      alt={lostItem.imageAlt ?? lostItem.title}
                      className="w-full h-40 rounded-lg"
                    />
                    <h3 className="mt-3 font-display text-sm font-semibold text-ink">
                      {lostItem.title}
                    </h3>
                    <div className="mt-2 space-y-1 text-xs text-muted">
                      <p className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-forest" />
                        <span className="truncate">{lostItem.location}</span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 shrink-0 text-forest" />
                        <span>{lostItem.dateTime}</span>
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-border bg-ivory/50 p-4">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-forest">
                        Found Report
                      </span>
                      <span className="text-[11px] font-medium text-muted">
                        {foundItem.id}
                      </span>
                    </div>
                    <ItemImage
                      src={foundItem.imageUrl}
                      alt={foundItem.imageAlt ?? foundItem.title}
                      className="w-full h-40 rounded-lg"
                    />
                    <h3 className="mt-3 font-display text-sm font-semibold text-ink">
                      {foundItem.title}
                    </h3>
                    <div className="mt-2 space-y-1 text-xs text-muted">
                      <p className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-forest" />
                        <span className="truncate">{foundItem.location}</span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 shrink-0 text-forest" />
                        <span>{foundItem.dateTime}</span>
                      </p>
                    </div>
                  </div>
                </div>

                {/* Match Confidence Breakdown */}
                <div className="lg:col-span-5 rounded-xl border border-border bg-ivory/40 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-medium text-muted">
                        Composite Confidence
                      </p>
                      <p className="font-display text-2xl font-semibold text-ink tabular-nums">
                        {activeMatch.score.overall}%
                      </p>
                    </div>
                    <MatchScorePill score={activeMatch.score.overall} />
                  </div>

                  <div className="space-y-2.5 pt-1">
                    {[
                      {
                        label: 'Visual Similarity',
                        val: activeMatch.score.visualSimilarity,
                      },
                      {
                        label: 'Spatial Proximity',
                        val: activeMatch.score.spatialProximity,
                      },
                      {
                        label: 'Temporal Overlap',
                        val: activeMatch.score.temporalOverlap,
                      },
                      {
                        label: 'Attribute Alignment',
                        val: activeMatch.score.attributeMatch,
                      },
                    ].map((metric) => (
                      <div key={metric.label}>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-muted font-medium">
                            {metric.label}
                          </span>
                          <span className="font-semibold text-ink tabular-nums">
                            {metric.val}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-border overflow-hidden">
                          <motion.div
                            key={`${activeMatch.id}-${metric.label}`}
                            initial={{ width: 0 }}
                            animate={{ width: `${metric.val}%` }}
                            transition={{ duration: 0.45, ease: 'easeOut' }}
                            className="h-full rounded-full bg-forest"
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-border space-y-1.5">
                    {activeMatch.highlights.slice(0, 2).map((h) => (
                      <p
                        key={h}
                        className="flex items-start gap-2 text-xs text-ink/90"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-forest shrink-0 mt-0.5" />
                        <span>{h}</span>
                      </p>
                    ))}
                  </div>

                  <div className="pt-1 flex items-center justify-between">
                    <span className="text-xs text-muted flex items-center gap-1">
                      <Compass className="h-3.5 w-3.5 text-forest" />
                      {activeMatch.distanceLabel} · {activeMatch.timeDeltaLabel}
                    </span>
                    <Link
                      to="/matches"
                      className="text-xs font-semibold text-forest hover:text-forest-hover transition-colors"
                    >
                      Open your Match Center →
                    </Link>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </section>


        {/* Feature Section */}
        <section
          id="features"
          className="max-w-6xl mx-auto px-4 sm:px-8 py-16 sm:py-24"
        >
          <div className="max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-forest">
              Architecture
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-semibold text-ink">
              Designed for calm, high-trust reunions.
            </h2>
            <p className="mt-3 text-sm sm:text-base text-muted leading-relaxed">
              No noisy bulletin boards or endless scrolling. Foundly structures
              every report, scores candidate pairs transparently, and guides
              both parties to a safe handoff.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
            {FEATURES.map(({ icon: Icon, title, description }) => (
              <div
                key={title}
                className="rounded-2xl border border-border bg-surface p-6 flex flex-col justify-between hover:border-border-strong transition-colors"
              >
                <div>
                  <div className="h-10 w-10 rounded-xl bg-forest-soft text-forest flex items-center justify-center mb-5">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="font-display text-base font-semibold text-ink">
                    {title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">
                    {description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Final CTA */}
        <section className="max-w-6xl mx-auto px-4 sm:px-8 pb-20">
          <div className="rounded-2xl bg-forest text-ivory px-6 sm:px-12 py-10 sm:py-14 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="max-w-xl">
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-ivory">
                Ready to report an item?
              </h2>
              <p className="mt-2 text-sm sm:text-base text-ivory/80">
                Submit a lost or found report, compare possible matches,
                and track your recovery from the workspace.

              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 rounded-xl bg-lime px-5 py-3 text-sm font-semibold text-ink hover:bg-lime-deep transition-colors"
              >
                Launch Dashboard
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-surface">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <BrandLogo to="/" showTagline size="sm" />
          <div className="flex flex-wrap items-center gap-5 text-xs text-muted">
            <Link to="/dashboard" className="hover:text-ink transition-colors">
              Dashboard
            </Link>
            <Link to="/report" className="hover:text-ink transition-colors">
              Report Item
            </Link>
            <Link to="/matches" className="hover:text-ink transition-colors">
              Match Center
            </Link>
            <Link to="/recovery" className="hover:text-ink transition-colors">
              Recovery Center
            </Link>
            <a href="#match-preview" className="hover:text-ink transition-colors">Sample Preview</a>
          </div>
        </div>
      </footer>
    </div>
  );
};
