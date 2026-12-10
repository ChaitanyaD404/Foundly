import React, { useState } from 'react';
import {
  Clock,
  FilePlus2,
  FolderLock,
  Lock,
  MapPin,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { StatusPill } from '../components/StatusPill';
import { ItemImage } from '../components/ItemImage';
import { useAuth } from '../context/useAuth';

export const MyReportsPage: React.FC = () => {
  const {
    user,
    authLoading,
    privateReports,
    workspaceLoading,
    deletePrivateReport,
  } = useAuth();
  const [filterType, setFilterType] = useState<'all' | 'lost' | 'found'>('all');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  if (authLoading) {
    return (
      <div className="rounded-2xl border border-border bg-surface p-10 text-center text-sm text-muted">
        Checking session...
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
          Sign in to view My Reports
        </h2>
        <p className="text-sm text-muted leading-relaxed">
          Private lost and found reports are isolated to your member account and
          kept separate from public demonstration matches.
        </p>
        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/auth?mode=login&next=/my-reports"
            className="rounded-xl bg-forest px-5 py-2.5 text-xs font-medium text-ivory hover:bg-forest-hover transition-colors"
          >
            Sign in
          </Link>
          <Link
            to="/auth?mode=register&next=/my-reports"
            className="rounded-xl border border-border-strong bg-surface px-5 py-2.5 text-xs font-medium text-ink hover:bg-ivory transition-colors"
          >
            Create account
          </Link>
        </div>
      </div>
    );
  }

  const filtered =
    filterType === 'all'
      ? privateReports
      : privateReports.filter((r) => r.type === filterType);

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await deletePrivateReport(id);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-ink">
              My Reports
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-forest/25 bg-forest-soft px-2.5 py-0.5 text-[11px] font-medium text-forest">
              <FolderLock className="h-3 w-3" />
              Private · {user.authProvider === 'guest' ? 'Guest workspace' : user.email}
            </span>
          </div>
          <p className="mt-1 text-sm text-muted">
            Persisted lost and found reports owned by your member account.
            Isolated from other users and public demo data.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            to="/report?type=lost"
            className="inline-flex items-center gap-1.5 rounded-xl bg-forest px-4 py-2.5 text-xs font-medium text-ivory hover:bg-forest-hover transition-colors whitespace-nowrap"
          >
            <FilePlus2 className="h-3.5 w-3.5 text-lime" />
            New Lost Report
          </Link>
          <Link
            to="/report?type=found"
            className="inline-flex items-center gap-1.5 rounded-xl border border-border-strong bg-surface px-4 py-2.5 text-xs font-medium text-ink hover:bg-ivory transition-colors whitespace-nowrap"
          >
            New Found Report
          </Link>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-surface overflow-hidden">
        <div className="px-5 py-4 border-b border-border flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-semibold text-ink">
            Your Persisted Reports ({filtered.length})
          </span>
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

        {workspaceLoading ? (
          <div className="p-10 text-center text-sm text-muted">
            Loading your reports...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-ink">
              No private reports yet
            </p>
            <p className="text-xs text-muted">
              Submit a lost or found report while signed in to persist it here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {filtered.map((report) => (
              <div
                key={report.id}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-ivory/50 transition-colors"
              >
                <div className="flex items-start gap-4 min-w-0 flex-1">
                  {report.imageUrl && (
                    <ItemImage
                      src={report.imageUrl}
                      alt={report.title}
                      className="h-14 w-14 rounded-xl shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                          report.type === 'lost'
                            ? 'bg-ivory text-ink border border-border-strong'
                            : 'bg-forest-soft text-forest'
                        }`}
                      >
                        {report.type}
                      </span>
                      <h3 className="text-sm font-semibold text-ink">
                        {report.title}
                      </h3>
                      <StatusPill status={report.status as 'Active Search'} />
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      {report.category} · {report.brandModel} · {report.color}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3 text-forest shrink-0" />
                        {report.location}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 shrink-0" />
                        {report.dateTime}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={deletingId === report.id}
                    onClick={() => handleDelete(report.id)}
                    aria-label={`Delete ${report.title}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-muted hover:text-red-700 hover:border-red-300 transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
