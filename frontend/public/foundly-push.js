self.addEventListener('push', event => {
  let payload;
  try {
    payload = event.data?.json();
  } catch {
    return;
  }
  if (payload?.data?.foundly !== 'notification') return;
  event.waitUntil(self.registration.showNotification('Foundly update', {
    body: 'Open Foundly to review your alerts.',
    icon: '/favicon.svg',
    tag: 'foundly-update',
  }));
});

self.addEventListener('notificationclick', event => {
  if (event.notification.tag !== 'foundly-update') return;
  event.notification.close();
  event.waitUntil(self.clients.openWindow('/dashboard?notifications=open'));
});
