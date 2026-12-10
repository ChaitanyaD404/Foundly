export function createNotificationStore(db, push) {
  const insertNotification = db.prepare(`
    INSERT OR IGNORE INTO notifications (id, user_id, category, title, message, action_path, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const listNotifications = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100');
  const readNotification = db.prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND id = ? AND read_at IS NULL');
  const readAllNotifications = db.prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL');

  function notifyParticipants(record, key, category, title, message, actionPath) {
    const now = new Date().toISOString();
    for (const user of [record.lost_user_id, record.found_user_id]) {
      const notification = insertNotification.run(`${key}:${user}`, user, category, title, message, actionPath, now);
      if (notification.changes && push.configured) setImmediate(() => void push.send(user));
    }
  }

  function markRead(userId, id) {
    const now = new Date().toISOString();
    if (id === null) readAllNotifications.run(now, userId);
    else readNotification.run(now, userId, id);
  }

  function list(userId) {
    return listNotifications.all(userId).map((row) => ({
      id: row.id,
      category: row.category,
      title: row.title,
      message: row.message,
      actionPath: row.action_path,
      timestamp: row.created_at,
      read: Boolean(row.read_at),
      isDemo: false,
    }));
  }

  return { list, markRead, notifyParticipants };
}
