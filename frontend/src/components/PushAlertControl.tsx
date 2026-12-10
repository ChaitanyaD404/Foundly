import { useEffect, useState } from 'react';

const builtSettings = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};
const builtVapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;
type WebConfig = {
  settings: { apiKey: string; projectId: string; messagingSenderId: string; appId: string };
  vapidKey: string;
};
const buildConfig: WebConfig | null = builtVapidKey && Object.values(builtSettings).every(Boolean)
  ? { settings: builtSettings, vapidKey: builtVapidKey } : null;
const tokenKey = 'foundly-push-device';

export function PushAlertControl() {
  const [config, setConfig] = useState<WebConfig | null>(null);
  const [token, setToken] = useState(() => sessionStorage.getItem(tokenKey));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!('Notification' in window) || !('serviceWorker' in navigator)) return;
    const controller = new AbortController();
    void fetch('/api/notifications/push', { signal: controller.signal })
      .then(response => response.ok ? response.json() : { enabled: false })
      .then(data => setConfig(data.enabled ? data.webConfig ?? buildConfig : null)).catch(() => {});
    return () => controller.abort();
  }, []);

  async function toggle() {
    if (!config) return;
    const { settings, vapidKey } = config;
    setBusy(true);
    setMessage('');
    try {
      let device = token;
      if (!device) {
        if (await Notification.requestPermission() !== 'granted') {
          setMessage('Browser notification permission was not granted.');
          return;
        }
        const [{ getApps, initializeApp }, { getMessaging, getToken, isSupported }] = await Promise.all([
          import('firebase/app'), import('firebase/messaging'),
        ]);
        if (!await isSupported()) {
          setMessage('This browser does not support Firebase push.');
          return;
        }
        const app = getApps().find(item => item.name === 'foundly-push') ?? initializeApp(settings, 'foundly-push');
        const registration = await navigator.serviceWorker.register('/foundly-push.js');
        const activeWorker = await navigator.serviceWorker.ready;
        if (activeWorker.scope !== registration.scope) throw new Error('Unexpected push worker scope');
        device = await getToken(getMessaging(app), { serviceWorkerRegistration: activeWorker, vapidKey });
        if (!device) throw new Error('Device registration unavailable');
      }
      const response = await fetch('/api/notifications/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: device, remove: Boolean(token) }),
      });
      if (!response.ok) throw new Error('Could not update alerts');
      if (token) sessionStorage.removeItem(tokenKey);
      else sessionStorage.setItem(tokenKey, device);
      setToken(token ? null : device);
      setMessage(token ? 'Browser alerts turned off.' : 'Browser alerts turned on.');
    } catch {
      setMessage('Could not update browser alerts. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (!config) return null;
  return (
    <div className="px-5 py-3 border-b border-border">
      <button type="button" onClick={() => void toggle()} disabled={busy} className="text-sm font-semibold text-forest underline disabled:opacity-60">
        {token ? 'Turn off browser alerts' : 'Turn on browser alerts'}
      </button>
      <p role="status" className="text-xs text-muted mt-1">{message}</p>
    </div>
  );
}
