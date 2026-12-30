const CACHE_NAME = 'controle-despesa-v5';
const APP_VERSION = '5';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './styles.css?v=' + APP_VERSION,
  './app.js?v=' + APP_VERSION,
  './manifest.json?v=' + APP_VERSION,
  './assets/logo.webp?v=' + APP_VERSION,
  './icons/icon-192.png?v=' + APP_VERSION,
  './icons/icon-512.png?v=' + APP_VERSION,
  './icons/icon-maskable-512.png?v=' + APP_VERSION,
  './icons/apple-touch-icon.png?v=' + APP_VERSION,
  './icons/favicon-64.png?v=' + APP_VERSION
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        ASSETS_TO_CACHE.map((url) =>
          cache.add(new Request(url, { cache: 'reload' }))
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isAppCode =
    req.mode === 'navigate' ||
    url.pathname.endsWith('.html') ||
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.css') ||
    url.pathname.endsWith('/manifest.json');

  // Código e páginas: sempre tenta a rede primeiro (atualizações imediatas), cache como fallback offline
  if (isAppCode) {
    event.respondWith(
      fetch(new Request(req, { cache: 'no-cache' }))
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((cached) => {
            if (cached) return cached;
            if (req.mode === 'navigate') return caches.match('./index.html');
            return undefined;
          })
        )
    );
    return;
  }

  // Imagens e ícones: cache primeiro com atualização em segundo plano
  event.respondWith(
    caches.match(req).then((cached) => {
      const fetchPromise = fetch(req)
        .then((networkRes) => {
          if (networkRes && networkRes.ok) {
            const copy = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return networkRes;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});

