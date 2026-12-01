const CACHE_NAME = 'ecoxp-ufms-v3.6.0';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css',
  './js/data.js',
  './js/catalog.js',
  './js/qrcode.js',
  './js/selo.js',
  './js/ai.js',
  './js/app.js',
  './assets/logo.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/coletor.jpeg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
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
  const url = new URL(event.request.url);

  // Never cache external AI API calls or PHP proxy endpoints
  if (
    event.request.method !== 'GET' ||
    url.pathname.includes('/api/') ||
    url.hostname.includes('generativelanguage.googleapis.com') ||
    url.hostname.includes('api.openai.com') ||
    url.hostname.includes('api.groq.com')
  ) {
    return;
  }

  // Same-origin: network-first for fresh updates during demo, fallback to cache offline
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => caches.match(event.request))
    );
  }
});
