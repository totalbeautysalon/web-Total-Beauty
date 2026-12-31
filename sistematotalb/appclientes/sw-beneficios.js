const CACHE_NAME = 'tb-beneficios-v36';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll([
        './index.html',
        './exterior.jpeg',
        '../css/beneficios.css',
        '../js/beneficios.js',
        '../imagenes/logo.png',
      ]).catch(() => {})
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const reqUrl = String((event.request && event.request.url) || '');
  const isCacheableMedia =
    reqUrl.includes('/appclientes/reel/') ||
    reqUrl.includes('/exterior.jpeg') ||
    reqUrl.includes('/imagenes/');

  if (isCacheableMedia) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(event.request).then((cached) => {
          if (cached) return cached;
          return fetch(event.request).then((networkRes) => {
            if (networkRes && networkRes.ok && networkRes.type !== 'opaque') {
              cache.put(event.request, networkRes.clone()).catch(() => {});
            }
            return networkRes;
          });
        })
      ).catch(() => fetch(event.request))
    );
    return;
  }

  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});
