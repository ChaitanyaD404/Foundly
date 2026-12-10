import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  CheckCheck,
  GitCompare,
  Info,
  Route,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PushAlertControl } from './PushAlertControl';
import { useAuth } from '../context/useAuth';
import type { NotificationCategory } from '../types/foundly';

interface NotificationPanelProps {
  open: boolean;
  onClose: () => void;
}

const CATEGORY_ICON: Record<NotificationCategory, React.ReactNode> = {
  match: <GitCompare className="h-4 w-4 text-forest" />,
  recovery: <Route className="h-4 w-4 text-forest" />,
  verification: <ShieldCheck className="h-4 w-4 text-forest" />,
  system: <Info className="h-4 w-4 text-muted" />,
};

export const NotificationPanel: React.FC<NotificationPanelProps> = ({
  open,
  onClose,
}) => {
  const {
    notifications,
    unreadCount,
    markNotificationRead,
    markAllNotificationsRead,
  } = useAuth();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const navigate = useNavigate();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    dialog?.querySelector<HTMLElement>('button')?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
      }
      if (event.key !== 'Tab' || !dialog) return;
      const buttons = Array.from(dialog.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]'));
      const first = buttons[0];
      const last = buttons.at(-1);
      if ((event.shiftKey && document.activeElement === first) || (!event.shiftKey && document.activeElement === last) || !dialog.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      if (previous?.isConnected) previous.focus();
    };
  }, [open]);

  const visible =
    filter === 'unread'
      ? notifications.filter((n) => !n.read)
      : notifications;

  const handleItemClick = (id: string, actionPath?: string) => {
    markNotificationRead(id);
    if (actionPath) {
      navigate(actionPath);
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-ink/20"
            aria-hidden="true"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 36 }}
            ref={dialogRef}
            role="dialog"
            aria-label="Notifications"
            aria-modal="true"
            className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-md bg-surface border-l border-border shadow-xl flex flex-col"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <div className="flex items-center gap-2.5">
                <Bell className="h-4 w-4 text-forest" />
                <h2 className="font-display text-base font-semibold text-ink">
                  Notifications
                </h2>
                {unreadCount > 0 && (
                  <span className="rounded-full bg-lime px-2 py-0.5 text-[11px] font-semibold text-ink tabular-nums">
                    {unreadCount} new
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close notifications"
                className="rounded-lg p-1.5 text-muted hover:bg-ivory hover:text-ink transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <PushAlertControl />
            <div className="flex items-center justify-between px-5 py-2.5 border-b border-border bg-ivory/60">
              <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                    filter === 'all'
                      ? 'bg-forest text-ivory'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  All ({notifications.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilter('unread')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                    filter === 'unread'
                      ? 'bg-forest text-ivory'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  Unread ({unreadCount})
                </button>
              </div>

              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllNotificationsRead}
                  className="inline-flex items-center gap-1 text-xs font-medium text-forest hover:text-forest-hover transition-colors"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark all read
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-border">
              {visible.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
                  <div className="h-10 w-10 rounded-full bg-ivory border border-border flex items-center justify-center mb-3">
                    <Bell className="h-4 w-4 text-muted" />
                  </div>
                  <p className="text-sm font-medium text-ink">
                    You&apos;re all caught up
                  </p>
                  <p className="text-xs text-muted mt-1">
                    New match alerts and recovery updates will appear here.
                  </p>
                </div>
              ) : (
                visible.map((notif) => (
                  <button
                    key={notif.id}
                    type="button"
                    onClick={() => handleItemClick(notif.id, notif.actionPath)}
                    className={`w-full text-left px-5 py-4 transition-colors hover:bg-ivory/70 flex gap-3.5 items-start ${
                      !notif.read ? 'bg-forest-soft/35' : 'bg-surface'
                    }`}
                  >
                    <div className="mt-0.5 h-8 w-8 shrink-0 rounded-lg border border-border bg-ivory flex items-center justify-center">
                      {CATEGORY_ICON[notif.category]}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={`text-sm leading-snug ${
                            !notif.read
                              ? 'font-semibold text-ink'
                              : 'font-medium text-ink/90'
                          }`}
                        >
                          {notif.title}
                        </p>
                        {!notif.read && (
                          <span
                            className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-forest"
                            aria-label="Unread"
                          />
                        )}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-muted">
                        {notif.message}
                      </p>
                      <div className="mt-2 flex items-center justify-between">
                        <span className="text-[11px] font-medium text-muted">
                          {new Date(notif.timestamp).toLocaleString()}
                        </span>
                        {notif.actionPath && (
                          <span className="text-[11px] font-medium text-forest">
                            Open workspace →
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>

            <div className="px-5 py-3 border-t border-border bg-ivory/70 text-[11px] text-muted flex items-center justify-between">
              <span>Foundly Notification Stream</span>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
};
