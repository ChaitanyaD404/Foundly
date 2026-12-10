import type { AssistantWorkspace } from './recoveryAssistant';

const reported = [{ id: 'sample-camera' }];

export const scenarios = {
  new: { reports: [], matches: [], recoveries: [] },
  match: {
    reports: reported,
    matches: [{
      id: 'sample-match',
      viewerRole: 'lost_owner',
      lostReport: { title: 'Leica Q2 camera' },
      foundReport: { title: 'Black camera with leather strap' },
      highlights: ['Both reports mention the campus library', 'Photo and item details are similar'],
      score: { overall: 90, category: 100, text: 82, location: 100, time: 95, image: 87 },
      status: 'Pending Verification',
    }],
    recoveries: [],
  },
  waiting: {
    reports: reported,
    matches: [],
    recoveries: [{
      id: 'sample-recovery',
      itemTitle: 'Leica Q2 camera',
      viewerRole: 'lost_owner',
      currentStage: 'Scheduling',
      ownerConfirmed: true,
      finderConfirmed: false,
    }],
  },
} satisfies Record<string, AssistantWorkspace>;

export type Scenario = keyof typeof scenarios;
