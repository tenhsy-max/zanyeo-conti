// 잔여세상 3D 콘티 스튜디오 — 오프라인 캐시용 서비스 워커 (외부 요청 없음)
const CACHE = 'zanyeo-storyboard-v0.8.1-scan-loader';
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './layout.css',
  './app.js',
  './part1.js',
  './manifest.webmanifest',
  './canon/fixed-block.json',
  './canon/part1-cuts.json',
  './canon/part1-text.json',
  './vendor/three.module.min.js',
  './scan-loader.js',
  './scan-loader.css',
  './vendor/GLTFLoader.js',
  './vendor/BufferGeometryUtils.js',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
