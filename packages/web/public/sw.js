/* Plateline service worker: the app shell works offline.
   Network first so a new version is picked up as soon as the phone is online; the cache is the fallback. */
const CACHE = 'plateline-shell-v5';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './male_base_mesh.glb', './models/exercises.glb'];
let workoutTimerId = null;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});
self.addEventListener('message', (e) => {
  const msg = e.data;
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'WORKOUT_TIMER_CANCEL') {
    if (workoutTimerId !== null) {
      clearTimeout(workoutTimerId);
      workoutTimerId = null;
    }
    return;
  }
  if (msg.type === 'WORKOUT_TIMER_SCHEDULE') {
    if (workoutTimerId !== null) clearTimeout(workoutTimerId);
    const delay = Math.max(0, Number(msg.endsAt) - Date.now());
    workoutTimerId = setTimeout(() => {
      workoutTimerId = null;
      self.registration.showNotification(msg.title || 'Rest over — back to work', {
        body: msg.body || 'Time for your next set.',
        icon: './icon-192.png',
        badge: './icon-192.png',
        tag: msg.tag || 'plateline-workout',
        renotify: true,
        silent: false,
        vibrate: [200, 100, 200],
      }).catch(() => {});
    }, delay);
  }
});
self.addEventListener('notificationclick', (e) => {
  if (e.action === 'skip-rest' || e.action === 'add-15') {
    e.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
        for (const c of list) c.postMessage({ type: 'WORKOUT_NOTIFICATION_ACTION', action: e.action });
      }),
    );
    return;
  }
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((list) => (list[0] ? list[0].focus() : self.clients.openWindow('./'))));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin || new URL(req.url).pathname.startsWith('/api/')) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()))),
  );
});
