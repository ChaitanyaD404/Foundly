import assert from 'node:assert/strict';
import test from 'node:test';
import { advise } from '../src/assistant/recoveryAssistant.ts';
import { scenarios } from '../src/assistant/scenarios.ts';

for (const [prompt, path] of [
  ['My wallet is missing', '/report?type=lost'],
  ['I picked up a wallet', '/report?type=found'],
]) {
  test(`interprets report intent: ${prompt}`, () => {
    assert.equal(advise(scenarios.new, prompt).action.to, path);
  });
}

test('guides users with no reports and explains when an alert is expected', () => {
  assert.equal(advise(scenarios.new).action, undefined);
  const workspace = { ...scenarios.match, matches: [] };
  assert.equal(advise(workspace).action.to, '/my-reports');
  assert.equal(advise(workspace, 'Check my matches').title, 'No candidates need review');
  assert.equal(advise(workspace, 'Check pickup').title, 'No active handoff yet');
});

test('ownership guidance reflects the member role and links to the candidate', () => {
  const [candidate] = scenarios.match.matches;
  const finder = { ...candidate, id: 'case & special', viewerRole: 'found_reporter' };
  const workspace = { ...scenarios.match, matches: [finder] };
  assert.match(advise(scenarios.match).explanation, /90% candidate score/);
  assert.equal(advise(workspace).title, 'The owner needs to answer');
  assert.equal(advise(workspace).action.to, '/matches?match=case%20%26%20special');
  assert.equal(advise({ ...workspace, matches: [{ ...finder, status: 'Verified' }] }).action.to, '/my-reports');
});

test('explicit match requests take precedence over active recovery', () => {
  const workspace = { ...scenarios.match, recoveries: scenarios.waiting.recoveries };
  assert.equal(advise(workspace).title, 'Waiting for the other participant');
  assert.equal(advise(workspace, 'Verify ownership').title, 'Review a possible match');
});

test('a finder sees stage-specific advice based on their own confirmation', () => {
  const [recovery] = scenarios.waiting.recoveries;
  const finder = { ...recovery, viewerRole: 'found_reporter' };
  const adviceAt = (currentStage, finderConfirmed = false) => advise({
    ...scenarios.waiting, recoveries: [{ ...finder, currentStage, finderConfirmed }],
  });
  assert.equal(adviceAt('Scheduling').title, 'Confirm when you’re ready for handoff');
  assert.equal(adviceAt('Handoff Ready').title, 'Confirm the exchange after it happens');
  assert.equal(adviceAt('Handoff Ready', true).title, 'Waiting for the other participant');
  assert.equal(adviceAt('Reunited', true).action.to, '/my-reports');
});
