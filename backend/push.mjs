import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';

export function createPush(db, env = process.env) {
  const configured = Boolean(env.FIREBASE_PROJECT_ID &&
    (env.GOOGLE_APPLICATION_CREDENTIALS || env.FIREBASE_USE_ADC === 'true' ||
      (env.FIREBASE_CLIENT_EMAIL && env.FIREBASE_PRIVATE_KEY)));
  const devices = db.prepare(`
    SELECT token FROM push_devices JOIN sessions ON sessions.id = push_devices.session_id
    WHERE sessions.user_id = ? AND revoked_at IS NULL AND expires_at > ?
    ORDER BY push_devices.updated_at DESC LIMIT 10
  `);
  const remove = db.prepare('DELETE FROM push_devices WHERE token = ?');
  const register = db.prepare(`
    INSERT INTO push_devices (token, session_id, updated_at) VALUES (?, ?, ?)
    ON CONFLICT(token) DO UPDATE SET session_id = excluded.session_id, updated_at = excluded.updated_at
  `);
  const unregister = db.prepare('DELETE FROM push_devices WHERE token = ? AND session_id = ?');

  async function send(userId) {
    if (!configured) return;
    const targets = devices.all(userId, new Date().toISOString());
    if (!targets.length) return;
    try {
      const application = getApps().find(app => app.name === 'foundly-push') ?? initializeApp({
        projectId: env.FIREBASE_PROJECT_ID,
        credential: env.FIREBASE_CLIENT_EMAIL && env.FIREBASE_PRIVATE_KEY
          ? cert({ projectId: env.FIREBASE_PROJECT_ID, clientEmail: env.FIREBASE_CLIENT_EMAIL, privateKey: env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n') })
          : applicationDefault(),
      }, 'foundly-push');
      const result = await getMessaging(application).sendEachForMulticast({
        tokens: targets.map(device => device.token),
        data: { foundly: 'notification' },
        webpush: { headers: { TTL: '300' } },
      });
      result.responses.forEach(({ error }, index) => {
        if (error?.code === 'messaging/registration-token-not-registered') remove.run(targets[index].token);
      });
    } catch {
      // The database-backed in-app notification remains available if push fails.
    }
  }

  const settings = {
    apiKey: env.FIREBASE_WEB_API_KEY,
    projectId: env.FIREBASE_PROJECT_ID,
    messagingSenderId: env.FIREBASE_WEB_MESSAGING_SENDER_ID,
    appId: env.FIREBASE_WEB_APP_ID,
  };
  const webConfig = env.FIREBASE_WEB_VAPID_KEY && Object.values(settings).every(Boolean)
    ? { settings, vapidKey: env.FIREBASE_WEB_VAPID_KEY }
    : null;
  return {
    configured,
    webConfig,
    register: (token, sessionId) => register.run(token, sessionId, new Date().toISOString()),
    unregister: (token, sessionId) => unregister.run(token, sessionId),
    send,
  };
}
