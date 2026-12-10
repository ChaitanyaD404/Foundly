export type ItemType = 'lost' | 'found';

export type ItemStatus =
  | 'Active Search'
  | 'Potential Match'
  | 'Verified'
  | 'In Recovery'
  | 'Reunited';

export interface ItemReport {
  id: string;
  type: ItemType;
  title: string;
  category: string;
  brandModel: string;
  color: string;
  distinguishingMarks: string;
  location: string;
  dateTime: string;
  status: ItemStatus;
  imageUrl: string;
  imageAlt?: string;
  reporterName: string;
  contactPreference: string;
  isDemo: boolean;
}

export interface MatchScoreBreakdown {
  overall: number;
  visualSimilarity: number;
  spatialProximity: number;
  temporalOverlap: number;
  attributeMatch: number;
}

export type MatchStatus = 'Pending Verification' | 'Verified' | 'Dismissed';

export interface MatchCandidate {
  id: string;
  lostItemId: string;
  foundItemId: string;
  score: MatchScoreBreakdown;
  status: MatchStatus;
  distanceLabel: string;
  timeDeltaLabel: string;
  verificationPrompt: string;
  verificationAnswerHint: string;
  highlights: string[];
  detectedAt: string;
  isDemo: boolean;
}

export type TimelineStepStatus = 'completed' | 'active' | 'pending';

export interface RecoveryTimelineStep {
  id: string;
  title: string;
  description: string;
  actor: 'Foundly Agent' | 'Owner' | 'Finder' | 'Custodian Desk';
  timestamp: string;
  status: TimelineStepStatus;
}

export interface RecoveryCase {
  id: string;
  matchId: string;
  itemTitle: string;
  itemImageUrl: string;
  ownerName: string;
  finderName: string;
  custodianLocation: string;
  handoffCode: string;
  currentStage: 'Verification' | 'Scheduling' | 'Handoff Ready' | 'Reunited';
  steps: RecoveryTimelineStep[];
  isDemo: boolean;
}

export type NotificationCategory = 'match' | 'recovery' | 'verification' | 'system';

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  category: NotificationCategory;
  read: boolean;
  actionPath?: string;
  isDemo: boolean;
}

export interface MemberUser {
  id: string;
  email: string;
  name: string;
  role: 'member';
  authProvider: 'password' | 'google' | 'facebook' | 'guest';
  emailVerified: boolean;
  createdAt: string;
}

export interface PrivateReport {
  id: string;
  userId?: string;
  type: ItemType;
  title: string;
  category: string;
  brandModel: string;
  color: string;
  distinguishingMarks: string;
  location: string;
  dateTime: string;
  status: string;
  contactPreference?: string;
  imageUrl: string | null;
  createdAt: string;
}

export interface RealMatch {
  id: string;
  lostReport: PrivateReport;
  foundReport: PrivateReport;
  viewerRole: 'lost_owner' | 'found_reporter';
  ownershipQuestion: string | null;
  score: {
    overall: number;
    category: number;
    text: number;
    location: number;
    time: number;
    image: number | null;
  };
  distanceLabel: string;
  timeDeltaLabel: string;
  highlights: string[];
  status: MatchStatus;
  verificationNote: string | null;
  createdAt: string;
}

export interface RealRecoveryCase {
  id: string;
  matchId: string;
  itemTitle: string;
  itemImageUrl: string | null;
  viewerRole: 'lost_owner' | 'found_reporter';
  handoffCode: string;
  custodianLocation: string;
  currentStage: 'Verification' | 'Scheduling' | 'Handoff Ready' | 'Reunited';
  ownerConfirmed: boolean;
  finderConfirmed: boolean;
  steps: RecoveryTimelineStep[];
  createdAt: string;
  updatedAt: string;
}
