export function createRecoveryTimeline(matchRow, location, handoffCode, nowIso) {
  return [
    {
      id: 's-1',
      title: 'Candidate Match Detected',
      description: `Matched at ${matchRow.overall_score}% confidence (${matchRow.distance_label}, ${matchRow.time_delta_label}).`,
      actor: 'Foundly Engine',
      timestamp: matchRow.created_at,
      status: 'completed',
    },
    {
      id: 's-2',
      title: 'Ownership Proof Submitted',
      description: 'The owner answered the finder’s private ownership question correctly.',
      actor: 'Owner',
      timestamp: nowIso,
      status: 'completed',
    },
    {
      id: 's-3',
      title: 'Pickup & Handoff Scheduling',
      description: `Coordinate safe handoff at ${location || 'designated meetup point'} using code ${handoffCode}.`,
      actor: 'Recovery Coordinator',
      timestamp: 'In progress',
      status: 'active',
    },
    {
      id: 's-4',
      title: 'Handoff Ready & Token Check',
      description: `Confirm handoff readiness and inspect item with token ${handoffCode}.`,
      actor: 'Custodian / Finder',
      timestamp: 'Pending',
      status: 'pending',
    },
    {
      id: 's-5',
      title: 'Reunited & Case Closed',
      description: 'Confirm item receipt to mark both reports Reunited.',
      actor: 'Owner',
      timestamp: 'Pending',
      status: 'pending',
    },
  ];
}

// Callers authorize the participant and check the expected stage before updating the case.
export function confirmRecoveryStep(recovery, userId, nowIso) {
  const ownerConfirmedAt = recovery.owner_confirmed_at || (recovery.lost_user_id === userId ? nowIso : null);
  const finderConfirmedAt = recovery.finder_confirmed_at || (recovery.found_user_id === userId ? nowIso : null);
  const steps = JSON.parse(recovery.steps_json || '[]');

  if (!ownerConfirmedAt || !finderConfirmedAt) {
    return { nextStage: recovery.current_stage, ownerConfirmedAt, finderConfirmedAt, steps };
  }

  if (recovery.current_stage === 'Handoff Ready') {
    return {
      nextStage: 'Reunited',
      ownerConfirmedAt,
      finderConfirmedAt,
      steps: steps.map((step) => step.status === 'completed' ? step : {
        ...step, status: 'completed', timestamp: nowIso,
      }),
    };
  }

  return {
    nextStage: 'Handoff Ready',
    ownerConfirmedAt: null,
    finderConfirmedAt: null,
    steps: steps.map((step) => {
      if (step.id === 's-3') return { ...step, status: 'completed', timestamp: nowIso };
      if (step.id === 's-4') return { ...step, status: 'active', timestamp: 'In progress' };
      return step;
    }),
  };
}
