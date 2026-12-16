// Keep one complete offline shell for this app. Never clear another site's caches.
const prefix = 'forza-mf-';
const cacheName = prefix + 'v2.0.1';
const shell = [
  './', './index.html', './style.css', './main.js', './gpu.js', './scan.js', './worker.js',
  './viewer.js', './example.js', './capture.js', './manifest.json', './favicon.ico',
  './apple-touch-icon.png', './android-chrome-192x192.png', './android-chrome-512x512.png'
];
const urls = new Set(shell.map(path => new URL(path, self.registration.scope).href));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(shell.map(path => new Request(path, {cache:'reload'})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(prefix) && name !== cacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search = '';
  if (!urls.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(url.href);
    return cached || fetch(event.request);
  })());
});
