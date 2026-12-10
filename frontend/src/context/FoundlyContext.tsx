import React, { createContext, useContext, useState } from 'react';
import {
  DEMO_ITEMS,
  DEMO_MATCHES,
  DEMO_NOTIFICATIONS,
  DEMO_RECOVERIES,
} from '../data/mockData';
import type {
  AppNotification,
  ItemReport,
  MatchCandidate,
  RecoveryCase,
} from '../types/foundly';

interface FoundlyContextValue {
  items: ItemReport[];
  matches: MatchCandidate[];
  recoveries: RecoveryCase[];
  notifications: AppNotification[];
  unreadCount: number;
  addReport: (
    report: Omit<ItemReport, 'id' | 'status' | 'isDemo'>
  ) => ItemReport;
  verifyMatch: (matchId: string, verificationNote: string) => RecoveryCase | null;
  dismissMatch: (matchId: string) => void;
  advanceRecoveryStep: (recoveryId: string) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
}

const FoundlyContext = createContext<FoundlyContextValue | undefined>(undefined);

export const FoundlyProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [items, setItems] = useState<ItemReport[]>(DEMO_ITEMS);
  const [matches, setMatches] = useState<MatchCandidate[]>(DEMO_MATCHES);
  const [recoveries, setRecoveries] = useState<RecoveryCase[]>(DEMO_RECOVERIES);
  const [notifications, setNotifications] =
    useState<AppNotification[]>(DEMO_NOTIFICATIONS);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const addReport = (
    input: Omit<ItemReport, 'id' | 'status' | 'isDemo'>
  ): ItemReport => {
    const newItem: ItemReport = {
      ...input,
      id: `rep-${Math.floor(200 + Math.random() * 700)}`,
      status: 'Active Search',
      isDemo: true,
    };

    setItems((prev) => [newItem, ...prev]);

    const newNotif: AppNotification = {
      id: `notif-${Date.now()}`,
      title: `${newItem.type === 'lost' ? 'Lost' : 'Found'} Report Indexed: ${newItem.title}`,
      message: `Foundly is scanning nearby ${newItem.type === 'lost' ? 'found' : 'lost'} reports around ${newItem.location}.`,
      timestamp: 'Just now',
      category: 'system',
      read: false,
      actionPath: '/dashboard',
      isDemo: true,
    };
    setNotifications((prev) => [newNotif, ...prev]);

    return newItem;
  };

  const verifyMatch = (
    matchId: string,
    verificationNote: string
  ): RecoveryCase | null => {
    const target = matches.find((m) => m.id === matchId);
    if (!target) return null;

    const lostItem = items.find((i) => i.id === target.lostItemId);
    const foundItem = items.find((i) => i.id === target.foundItemId);

    setMatches((prev) =>
      prev.map((m) => (m.id === matchId ? { ...m, status: 'Verified' } : m))
    );

    setItems((prev) =>
      prev.map((item) =>
        item.id === target.lostItemId || item.id === target.foundItemId
          ? { ...item, status: 'In Recovery' }
          : item
      )
    );

    const existing = recoveries.find((r) => r.matchId === matchId);
    if (existing) return existing;

    const handoffCode = `FND-${Math.floor(1000 + Math.random() * 8999)}`;
    const newRecovery: RecoveryCase = {
      id: `rec-${Date.now()}`,
      matchId,
      itemTitle: lostItem?.title ?? foundItem?.title ?? 'Verified Item',
      itemImageUrl: lostItem?.imageUrl ?? foundItem?.imageUrl ?? '',
      ownerName: lostItem?.reporterName ?? 'Item Owner',
      finderName: foundItem?.reporterName ?? 'Finder',
      custodianLocation: foundItem?.location ?? 'Foundly Partner Hub',
      handoffCode,
      currentStage: 'Scheduling',
      isDemo: true,
      steps: [
        {
          id: 's-1',
          title: 'Visual & Spatial Match Detected',
          description: `Matched at ${target.score.overall}% confidence (${target.distanceLabel}, ${target.timeDeltaLabel}).`,
          actor: 'Foundly Agent',
          timestamp: target.detectedAt,
          status: 'completed',
        },
        {
          id: 's-2',
          title: 'Ownership Proof Verified',
          description:
            verificationNote.trim() ||
            'Owner confirmed distinguishing attributes and ownership details.',
          actor: 'Owner',
          timestamp: 'Just now',
          status: 'completed',
        },
        {
          id: 's-3',
          title: 'Privacy-Safe Handoff Coordination',
          description: `Foundly Agent is coordinating a safe handoff window and issuing token ${handoffCode}.`,
          actor: 'Foundly Agent',
          timestamp: 'In progress',
          status: 'active',
        },
        {
          id: 's-4',
          title: 'Custodian / Finder Inspection',
          description: 'Verify item condition and handoff token at meetup.',
          actor: 'Custodian Desk',
          timestamp: 'Pending',
          status: 'pending',
        },
        {
          id: 's-5',
          title: 'Reunited & Case Closed',
          description: 'Confirm receipt to close the case and archive telemetry.',
          actor: 'Owner',
          timestamp: 'Pending',
          status: 'pending',
        },
      ],
    };

    setRecoveries((prev) => [newRecovery, ...prev]);

    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        title: `Recovery Initiated · ${handoffCode}`,
        message: `${newRecovery.itemTitle} verified. Agent is scheduling your handoff.`,
        timestamp: 'Just now',
        category: 'recovery',
        read: false,
        actionPath: '/recovery',
        isDemo: true,
      },
      ...prev,
    ]);

    return newRecovery;
  };

  const dismissMatch = (matchId: string) => {
    setMatches((prev) =>
      prev.map((m) => (m.id === matchId ? { ...m, status: 'Dismissed' } : m))
    );
  };

  const advanceRecoveryStep = (recoveryId: string) => {
    setRecoveries((prev) =>
      prev.map((rec) => {
        if (rec.id !== recoveryId) return rec;
        const activeIndex = rec.steps.findIndex((s) => s.status === 'active');
        if (activeIndex === -1) return rec;

        const updatedSteps = rec.steps.map((step, idx) => {
          if (idx === activeIndex) {
            return { ...step, status: 'completed' as const, timestamp: 'Just now' };
          }
          if (idx === activeIndex + 1) {
            return { ...step, status: 'active' as const, timestamp: 'In progress' };
          }
          return step;
        });

        const isFinished = activeIndex === rec.steps.length - 1;
        const nextStage: RecoveryCase['currentStage'] = isFinished
          ? 'Reunited'
          : activeIndex >= 2
            ? 'Handoff Ready'
            : 'Scheduling';

        if (isFinished) {
          const match = matches.find((m) => m.id === rec.matchId);
          if (match) {
            setItems((currItems) =>
              currItems.map((it) =>
                it.id === match.lostItemId || it.id === match.foundItemId
                  ? { ...it, status: 'Reunited' }
                  : it
              )
            );
          }
        }

        return {
          ...rec,
          currentStage: nextStage,
          steps: updatedSteps,
        };
      })
    );
  };

  const markNotificationRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  };

  const markAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  return (
    <FoundlyContext.Provider
      value={{
        items,
        matches,
        recoveries,
        notifications,
        unreadCount,
        addReport,
        verifyMatch,
        dismissMatch,
        advanceRecoveryStep,
        markNotificationRead,
        markAllNotificationsRead,
      }}
    >
      {children}
    </FoundlyContext.Provider>
  );
};

export const useFoundly = () => {
  const ctx = useContext(FoundlyContext);
  if (!ctx) {
    throw new Error('useFoundly must be used within a FoundlyProvider');
  }
  return ctx;
};
