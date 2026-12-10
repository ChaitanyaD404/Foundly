import { AuthContext } from './useAuth';
import React, {
  useCallback,
  useEffect,
  useState,
} from 'react';
import type {
  AppNotification,
  ItemType,
  MemberUser,
  PrivateReport,
  RealMatch,
  RealRecoveryCase,
} from '../types/foundly';

export interface CreatePrivateReportInput {
  type: ItemType;
  title: string;
  category: string;
  brandModel: string;
  color: string;
  distinguishingMarks: string;
  location: string;
  dateTime: string;
  contactPreference: string;
  imageDataUrl?: string;
  imageMime?: string;
  claimQuestion?: string;
  claimAnswer?: string;
}

export interface AuthContextValue {
  user: MemberUser | null;
  authLoading: boolean;
  googleOidcEnabled: boolean;
  facebookOauthEnabled: boolean;
  privateReports: PrivateReport[];
  realMatches: RealMatch[];
  realRecoveries: RealRecoveryCase[];
  workspaceLoading: boolean;
  notifications: AppNotification[];
  unreadCount: number;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  register: (name: string, email: string, password: string) => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  startGuest: () => Promise<void>;
  logout: () => Promise<void>;
  refreshWorkspace: () => Promise<void>;
  createPrivateReport: (
    input: CreatePrivateReportInput
  ) => Promise<{ report: PrivateReport; matchesCreated: number }>;
  deletePrivateReport: (reportId: string) => Promise<void>;
  verifyRealMatch: (
    matchId: string,
    verificationNote: string
  ) => Promise<RealRecoveryCase>;
  dismissRealMatch: (matchId: string) => Promise<void>;
  advanceRealRecovery: (recoveryId: string, expectedStage: RealRecoveryCase['currentStage']) => Promise<RealRecoveryCase>;
}


async function parseApiResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      typeof (data as { error?: string }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<MemberUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [googleOidcEnabled, setGoogleOidcEnabled] = useState(false);
  const [facebookOauthEnabled, setFacebookOauthEnabled] = useState(false);
  const [privateReports, setPrivateReports] = useState<PrivateReport[]>([]);
  const [realMatches, setRealMatches] = useState<RealMatch[]>([]);
  const [realRecoveries, setRealRecoveries] = useState<RealRecoveryCase[]>([]);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const refreshWorkspace = useCallback(async (background = false) => {
    if (!background) setWorkspaceLoading(true);
    try {
      const [reportsRes, matchesRes, recoveriesRes] = await Promise.all([
        fetch('/api/reports', { credentials: 'include' }),
        fetch('/api/matches', { credentials: 'include' }),
        fetch('/api/recoveries', { credentials: 'include' }),
      ]);

      if (reportsRes.status === 401) {
        setPrivateReports([]);
        setRealMatches([]);
        setRealRecoveries([]);
        return;
      }

      if (reportsRes.ok) {
        const data = await parseApiResponse<{ reports: PrivateReport[] }>(reportsRes);
        setPrivateReports(data.reports);
      }
      if (matchesRes.ok) {
        const data = await parseApiResponse<{ matches: RealMatch[] }>(matchesRes);
        setRealMatches(data.matches);
      }
      if (recoveriesRes.ok) {
        const data = await parseApiResponse<{ recoveries: RealRecoveryCase[] }>(
          recoveriesRes
        );
        setRealRecoveries(data.recoveries);
      }
    } catch {
      // Keep current state on transient network error
    } finally {
      if (!background) setWorkspaceLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [providersRes, meRes] = await Promise.all([
          fetch('/api/auth/providers', { credentials: 'include' }).catch(() => null),
          fetch('/api/auth/me', { credentials: 'include' }),
        ]);

        if (!active) return;

        if (providersRes && providersRes.ok) {
          const prov = await parseApiResponse<{
            google?: { enabled?: boolean };
            facebook?: { enabled?: boolean };
          }>(providersRes);
          if (active) {
            setGoogleOidcEnabled(Boolean(prov.google?.enabled));
            setFacebookOauthEnabled(Boolean(prov.facebook?.enabled));
          }
        }

        if (meRes.ok) {
          const data = await parseApiResponse<{ user: MemberUser }>(meRes);
          if (!active) return;
          setUser(data.user);
          await refreshWorkspace();
        } else {
          setUser(null);
          setPrivateReports([]);
          setRealMatches([]);
          setRealRecoveries([]);
        }
      } catch {
        if (active) {
          setUser(null);
          setPrivateReports([]);
          setRealMatches([]);
          setRealRecoveries([]);
        }
      } finally {
        if (active) setAuthLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [refreshWorkspace]);

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    let newestNotification: string | undefined;
    async function poll() {
      if (document.visibilityState !== 'visible') return;
      try {
        const response = await fetch('/api/notifications', { signal: controller.signal });
        const data = await parseApiResponse<{ notifications: AppNotification[] }>(response);
        if (!controller.signal.aborted) {
          setNotifications(data.notifications);
          const newest = data.notifications[0]?.id;
          if (newest !== newestNotification) {
            newestNotification = newest;
            void refreshWorkspace(true);
          }
        }
      } catch {
        // A later poll retries transient failures.
      }
    }
    void poll();
    const timer = window.setInterval(() => void poll(), 8000);
    const onFocus = () => { void poll(); void refreshWorkspace(true); };
    window.addEventListener('focus', onFocus);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [user, refreshWorkspace]);

  function markRead(payload: { id: string } | { all: true }) {
    void fetch('/api/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).then(res => parseApiResponse<{ notifications: AppNotification[] }>(res))
      .then(data => setNotifications(data.notifications)).catch(() => {});
  }

  const register = async (name: string, email: string, password: string) => {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password }),
    });
    const data = await parseApiResponse<{ user: MemberUser }>(res);
    setUser(data.user);
    await refreshWorkspace();
  };

  const login = async (email: string, password: string) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await parseApiResponse<{ user: MemberUser }>(res);
    setUser(data.user);
    await refreshWorkspace();
  };

  const startGuest = async () => {
    const response = await fetch('/api/auth/guest', { method: 'POST', credentials: 'include' });
    const { user } = await parseApiResponse<{ user: MemberUser }>(response);
    setUser(user);
    await refreshWorkspace();
  };

  const logout = async () => {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
    }).catch(() => {});
    setUser(null);
    setNotifications([]);
    sessionStorage.removeItem('foundly-push-device');
    setPrivateReports([]);
    setRealMatches([]);
    setRealRecoveries([]);
  };

  const createPrivateReport = async (
    input: CreatePrivateReportInput
  ): Promise<{ report: PrivateReport; matchesCreated: number }> => {
    const res = await fetch('/api/reports', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const data = await parseApiResponse<{
      report: PrivateReport;
      matchesCreated: number;
    }>(res);
    await refreshWorkspace();
    return data;
  };

  const deletePrivateReport = async (reportId: string) => {
    const res = await fetch(`/api/reports/${encodeURIComponent(reportId)}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    await parseApiResponse<{ deleted: boolean }>(res);
    await refreshWorkspace();
  };

  const verifyRealMatch = async (
    matchId: string,
    verificationNote: string
  ): Promise<RealRecoveryCase> => {
    const res = await fetch(
      `/api/matches/${encodeURIComponent(matchId)}/verify`,
      {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ verificationNote }),
      }
    );
    const data = await parseApiResponse<{ recovery: RealRecoveryCase }>(res);
    await refreshWorkspace();
    return data.recovery;
  };

  const dismissRealMatch = async (matchId: string) => {
    const res = await fetch(
      `/api/matches/${encodeURIComponent(matchId)}/dismiss`,
      {
        method: 'POST',
        credentials: 'include',
      }
    );
    await parseApiResponse<{ dismissed: boolean }>(res);
    await refreshWorkspace();
  };

  const advanceRealRecovery = async (
    recoveryId: string, expectedStage: RealRecoveryCase['currentStage']
  ): Promise<RealRecoveryCase> => {
    const res = await fetch(
      `/api/recoveries/${encodeURIComponent(recoveryId)}/advance`,
      {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expectedStage }),
      }
    );
    const data = await parseApiResponse<{ recovery: RealRecoveryCase }>(res);
    await refreshWorkspace();
    return data.recovery;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authLoading,
        googleOidcEnabled,
        facebookOauthEnabled,
        privateReports,
        realMatches,
        realRecoveries,
        workspaceLoading,
        notifications: user ? notifications : [],
        unreadCount: user ? notifications.filter(notification => !notification.read).length : 0,
        markNotificationRead: id => markRead({ id }),
        markAllNotificationsRead: () => markRead({ all: true }),
        register,
        login,
        startGuest,
        logout,
        refreshWorkspace,
        createPrivateReport,
        deletePrivateReport,
        verifyRealMatch,
        dismissRealMatch,
        advanceRealRecovery,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
