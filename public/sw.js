/**
 * Notomee Web Push Service Worker
 * Handles incoming VAPID push notifications and notification click navigation.
 */

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'Reminder: Notomee',
    body: 'Ada reminder jadwal baru untuk Anda.',
    tag: 'notomee-push',
    url: '/?tab=calendar',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        const rawTitle =
          typeof parsed.title === 'string' && parsed.title.trim()
            ? parsed.title.trim().replace(/^Pengingat:\s*/i, 'Reminder: ')
            : payload.title;
        const rawUrl =
          typeof parsed.url === 'string' && parsed.url.trim()
            ? parsed.url.trim()
            : payload.url;
        payload = {
          title: rawTitle,
          body: typeof parsed.body === 'string' && parsed.body.trim() ? parsed.body : payload.body,
          tag: typeof parsed.tag === 'string' && parsed.tag.trim() ? parsed.tag : payload.tag,
          url: rawUrl === '/' ? '/?tab=calendar' : rawUrl,
        };
      }
    } catch {
      try {
        const text = event.data.text();
        if (text && text.trim()) {
          payload.body = text.trim();
        }
      } catch {
        // Keep default payload
      }
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/notomee-n-icon.png',
      badge: '/badge-n.png',
      tag: payload.tag,
      data: { url: payload.url },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const rawUrl =
    event.notification &&
    event.notification.data &&
    typeof event.notification.data.url === 'string' &&
    event.notification.data.url.trim()
      ? event.notification.data.url.trim()
      : '/?tab=calendar';

  const normalizedUrl = rawUrl === '/' ? '/?tab=calendar' : rawUrl;
  const targetUrlObj = new URL(normalizedUrl, self.location.origin);
  if (!targetUrlObj.searchParams.has('tab')) {
    targetUrlObj.searchParams.set('tab', 'calendar');
  }
  const targetUrl = targetUrlObj.href;

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (client.url.startsWith(self.location.origin) && 'focus' in client) {
            return client.focus().then((focusedClient) => {
              const activeClient = focusedClient || client;
              if (activeClient && 'postMessage' in activeClient) {
                const targetTab = targetUrlObj.searchParams.get('tab') || 'calendar';
                activeClient.postMessage({
                  type: 'NOTOMEE_NAVIGATE_TAB',
                  tab: targetTab,
                  url: targetUrl,
                });
              }
              return activeClient;
            });
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
