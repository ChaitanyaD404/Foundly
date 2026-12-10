import React from 'react';
import type { ItemStatus, MatchStatus } from '../types/foundly';

type StatusValue = ItemStatus | MatchStatus | 'Scheduling' | 'Handoff Ready' | 'Verification';

const STATUS_STYLES: Record<string, string> = {
  'Active Search': 'bg-ivory text-ink border-border-strong',
  'Potential Match': 'bg-lime/70 text-ink border-lime-deep',
  'Pending Verification': 'bg-lime/70 text-ink border-lime-deep',
  Verified: 'bg-forest text-ivory border-forest',
  'In Recovery': 'bg-forest-soft text-forest border-forest/20',
  Scheduling: 'bg-forest-soft text-forest border-forest/20',
  'Handoff Ready': 'bg-lime text-ink border-lime-deep',
  Verification: 'bg-ivory text-ink border-border-strong',
  Reunited: 'bg-forest text-lime border-forest',
  Dismissed: 'bg-ivory text-muted border-border',
};

export const StatusPill: React.FC<{ status: StatusValue }> = ({ status }) => {
  const style = STATUS_STYLES[status] ?? 'bg-ivory text-ink border-border';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${style}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          status === 'Verified' || status === 'Reunited'
            ? 'bg-lime'
            : status === 'Potential Match' ||
                status === 'Pending Verification' ||
                status === 'Handoff Ready'
              ? 'bg-forest'
              : 'bg-muted'
        }`}
      />
      {status}
    </span>
  );
};

export const DemoBadge: React.FC<{ label?: string }> = ({
  label = 'Demonstration Data',
}) => (
  <span className="inline-flex items-center gap-1.5 rounded-full border border-border-strong bg-surface px-2.5 py-0.5 text-[11px] font-medium text-muted">
    <span className="h-1.5 w-1.5 rounded-full bg-forest/60" />
    {label}
  </span>
);
