import type { PrivateReport, RealMatch, RealRecoveryCase } from '../types/foundly';

type MatchContext = Pick<RealMatch, 'id' | 'viewerRole' | 'score' | 'highlights' | 'status'> & {
  lostReport: Pick<PrivateReport, 'title'>;
  foundReport: Pick<PrivateReport, 'title'>;
};
type RecoveryContext = Pick<
  RealRecoveryCase, 'id' | 'itemTitle' | 'viewerRole' | 'currentStage' | 'ownerConfirmed' | 'finderConfirmed'
>;

export type AssistantWorkspace = {
  reports: readonly Pick<PrivateReport, 'id'>[];
  matches: readonly MatchContext[];
  recoveries: readonly RecoveryContext[];
};

export interface Advice {
  title: string;
  explanation: string;
  action?: { label: string; to: string };
}

function reportAdvice(type: 'lost' | 'found'): Advice {
  return type === 'lost' ? {
    title: 'Start a lost report',
    explanation: 'Add a clear photo, the item model or distinctive details, and when and where you last saw it. Foundly checks new found reports automatically.',
    action: { label: 'Report a lost item', to: '/report?type=lost' },
  } : {
    title: 'Start a found report',
    explanation: 'Record the location and time, then photograph the item. Set a private ownership question about a detail that does not appear in the report or photo.',
    action: { label: 'Report a found item', to: '/report?type=found' },
  };
}

function matchAdvice(match: MatchContext): Advice {
  const to = '/matches?match=' + encodeURIComponent(match.id);
  if (match.viewerRole === 'found_reporter') return {
    title: 'The owner needs to answer',
    explanation: `Foundly found a candidate for “${match.foundReport.title}”. The person who filed the lost report needs to answer the private question before recovery can start.`,
    action: { label: 'Review candidate', to },
  };
  const signal = match.highlights.slice(0, 2).join(' · ');
  return {
    title: 'Review a possible match',
    explanation: `“${match.lostReport.title}” has a ${match.score.overall}% candidate score.${signal ? ' ' + signal + '.' : ''} Check the photos and details, then answer the finder’s ownership question.`,
    action: { label: 'Open match and ownership question', to },
  };
}

function recoveryAdvice(recovery: RecoveryContext): Advice {
  const to = '/recovery?case=' + encodeURIComponent(recovery.id);
  const done = recovery.viewerRole === 'lost_owner' ? recovery.ownerConfirmed : recovery.finderConfirmed;
  const handoff = recovery.currentStage === 'Handoff Ready';
  const state = done ? 'Waiting for the other participant' : handoff ? 'Confirm the exchange after it happens' : 'Confirm when you’re ready for handoff';
  return {
    title: state,
    explanation: done
      ? `Your confirmation for “${recovery.itemTitle}” was recorded. Foundly advances the case when the other participant confirms this step.`
      : handoff
        ? `Both people confirmed readiness for “${recovery.itemTitle}”. Open the case to check the location and handoff code. Confirm the exchange only after it happens.`
        : `Ownership for “${recovery.itemTitle}” has been checked. Review the pickup details and confirm when you can make the handoff.`,
    action: { label: 'Open recovery case', to },
  };
}

export function advise(workspace: AssistantWorkspace, prompt = ''): Advice {
  const text = prompt.toLowerCase();
  const wantsRecovery = /\b(recovery|handoff|pickup|collect|reunited|return)\b/.test(text);
  const wantsMatches = /\b(match|matches|ownership|verify|verification)\b/.test(text);
  if (!wantsRecovery && !wantsMatches) {
    if (/\b(found|picked up)\b/.test(text)) return reportAdvice('found');
    if (/\b(lost|missing|misplaced)\b/.test(text)) return reportAdvice('lost');
  }

  const live = workspace.recoveries.find((item) => item.currentStage !== 'Reunited');
  const candidate = workspace.matches.find((item) => item.status === 'Pending Verification');
  if (wantsRecovery && !live) return {
    title: 'No active handoff yet',
    explanation: 'Recovery starts after the lost-item reporter answers the finder’s private question correctly.',
    action: { label: 'Open Match Center', to: '/matches' },
  };
  if (wantsMatches && !candidate) return {
    title: 'No candidates need review',
    explanation: 'Foundly checks new opposite reports automatically and posts an alert when it finds a candidate.',
    action: { label: 'Open Match Center', to: '/matches' },
  };
  if (live && !wantsMatches) return recoveryAdvice(live);
  if (candidate) return matchAdvice(candidate);
  if (workspace.reports.length) return {
    title: 'Your reports are being monitored',
    explanation: 'There’s nothing to verify or confirm right now. Foundly will alert you when another member submits a compatible report.',
    action: { label: 'View my reports', to: '/my-reports' },
  };
  return {
    title: 'What happened to the item?',
    explanation: 'Choose whether you lost or found it. I’ll guide you from filing a report through matching, ownership verification, and handoff.',
  };
}
