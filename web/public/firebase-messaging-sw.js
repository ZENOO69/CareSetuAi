/* Elder Care AI Background Emergency Push & FCM Service Worker */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'EMERGENCY ALERT — Elder Care AI',
    body: 'Open Elder Care AI immediately to view status and location.',
    data: { url: '/emergencies' },
  };
  try {
    if (event.data) {
      const json = event.data.json();
      payload = {
        title: json.notification?.title || json.title || payload.title,
        body: json.notification?.body || json.body || payload.body,
        data: {
          url: '/emergencies',
          ...(json.data || {}),
        },
      };
    }
  } catch {
    const text = event.data ? event.data.text() : '';
    if (text) payload.body = text;
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      tag: payload.data?.emergency_id || 'eldercare-sos',
      requireInteraction: true,
      vibrate: [400, 150, 400, 150, 600],
      data: payload.data,
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetPath = (event.notification.data && event.notification.data.url) || '/emergencies';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          client.postMessage({ type: 'ELDERCARE_OPEN_EMERGENCY', data: event.notification.data });
          return undefined;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetPath);
      }
      return undefined;
    }),
  );
});
