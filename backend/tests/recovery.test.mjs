import assert from 'node:assert/strict';
import test from 'node:test';
import { confirmRecoveryStep, createRecoveryTimeline } from '../recovery.mjs';

const detectedAt = '2026-12-10T09:00:00.000Z';
const verifiedAt = '2026-12-10T09:15:00.000Z';
const ownerReadyAt = '2026-12-10T10:00:00.000Z';
const finderReadyAt = '2026-12-10T11:00:00.000Z';
const finderReceivedAt = '2026-12-10T12:00:00.000Z';
const ownerReceivedAt = '2026-12-10T12:01:00.000Z';
const match = {
  overall_score: 86, distance_label: 'Same venue', time_delta_label: '< 1 hr apart', created_at: detectedAt,
};

function recoveryAt(stage, steps, ownerAt = null, finderAt = null) {
  return {
    lost_user_id: 'owner', found_user_id: 'finder', current_stage: stage,
    owner_confirmed_at: ownerAt, finder_confirmed_at: finderAt, steps_json: JSON.stringify(steps),
  };
}

test('opens a five-step timeline with only scheduling active', () => {
  const steps = createRecoveryTimeline(match, 'Campus library', 'FND-1234', verifiedAt);
  assert.deepEqual(steps.map(({ status }) => status), ['completed', 'completed', 'active', 'pending', 'pending']);
  assert.deepEqual(steps.slice(0, 2).map(({ timestamp }) => timestamp), [detectedAt, verifiedAt]);
  assert.match(steps[2].description, /Campus library.*FND-1234/);
  assert.match(createRecoveryTimeline(match, '', 'FND-1234', verifiedAt)[2].description, /designated meetup point/);
});

test('a single participant can retry without advancing or resetting their confirmation', () => {
  const steps = createRecoveryTimeline(match, 'Campus library', 'FND-1234', verifiedAt);
  const first = confirmRecoveryStep(recoveryAt('Scheduling', steps), 'owner', ownerReadyAt);
  assert.deepEqual(first, { nextStage: 'Scheduling', ownerConfirmedAt: ownerReadyAt, finderConfirmedAt: null, steps });
  assert.deepEqual(confirmRecoveryStep(recoveryAt('Scheduling', steps, ownerReadyAt), 'owner', finderReadyAt), first);
});

test('both participants confirm each stage and earlier timeline timestamps survive closure', () => {
  const steps = createRecoveryTimeline(match, 'Campus library', 'FND-1234', verifiedAt);
  const ready = confirmRecoveryStep(recoveryAt('Scheduling', steps, ownerReadyAt), 'finder', finderReadyAt);
  assert.equal(ready.nextStage, 'Handoff Ready');
  assert.equal(ready.ownerConfirmedAt, null);
  assert.equal(ready.finderConfirmedAt, null);
  assert.deepEqual(ready.steps.map(({ status }) => status), ['completed', 'completed', 'completed', 'active', 'pending']);

  const received = confirmRecoveryStep(recoveryAt('Handoff Ready', ready.steps), 'finder', finderReceivedAt);
  assert.equal(received.nextStage, 'Handoff Ready');
  assert.equal(received.finderConfirmedAt, finderReceivedAt);

  const closed = confirmRecoveryStep(
    recoveryAt('Handoff Ready', ready.steps, null, finderReceivedAt), 'owner', ownerReceivedAt
  );
  assert.equal(closed.nextStage, 'Reunited');
  assert.equal(closed.ownerConfirmedAt, ownerReceivedAt);
  assert.equal(closed.finderConfirmedAt, finderReceivedAt);
  assert.ok(closed.steps.every(({ status }) => status === 'completed'));
  assert.deepEqual(closed.steps.map(({ timestamp }) => timestamp), [
    detectedAt, verifiedAt, finderReadyAt, ownerReceivedAt, ownerReceivedAt,
  ]);
});
