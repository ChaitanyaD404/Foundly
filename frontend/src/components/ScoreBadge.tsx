import React from 'react';
import { Sparkles } from 'lucide-react';

interface ScoreBadgeProps {
  score: number;
  compact?: boolean;
}

export const ScoreBadge: React.FC<ScoreBadgeProps> = ({
  score,
  compact = false,
}) => {
  const isHigh = score >= 90;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-medium tabular-nums ${
        compact ? 'px-2 py-0.5 text-xs' : 'px-3 py-1 text-xs'
      } ${
        isHigh
          ? 'bg-forest text-lime'
          : 'bg-forest-soft text-forest border border-forest/15'
      }`}
    >
      <Sparkles className="h-3 w-3" aria-hidden="true" />
      {score}% Match
    </span>
  );
};
