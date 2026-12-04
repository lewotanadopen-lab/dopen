// sw.js - Service Worker Dopen PWA (Network-First agar update kode selalu segar & Supabase selalu realtime)
const DOPEN_CACHE = 'dopen-pwa-shell-v1';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-dopen.png?v=2'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(DOPEN_CACHE)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== DOPEN_CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Jangan pernah cache API Supabase, peta, QR, atau domain eksternal
  if (url.origin !== self.location.origin) return;

  // Strategi Network-First: utamakan versi terbaru dari GitHub, fallback cache hanya saat offline
  event.respondWith(
    fetch(req)
      .then((networkRes) => {
        if (networkRes && networkRes.status === 200 && networkRes.type === 'basic') {
          const clone = networkRes.clone();
          caches.open(DOPEN_CACHE).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return networkRes;
      })
      .catch(() =>
        caches.match(req).then((cached) => {
          if (cached) return cached;
          if (req.mode === 'navigate') return caches.match('./index.html');
          return new Response('Koneksi internet terputus. Periksa jaringan Anda.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
          });
        })
      )
  );
});
