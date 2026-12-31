// Neckster: offline support.
// The page is fetched from the network first, so a new version is picked up as soon as you are online;
// the cached copy is used when offline. Fonts are cached the first time they load.
// Renamed from fretnav-* with the move to Neckster; activate removes every other cache, old names included.
const CACHE = 'neckster-v9';
const CORE = [
  './',
  './index.html',
  './style.css',
  './js/music.js',
  './js/strings.js',
  './js/audio.js',
  './js/app.js',
  './js/pan.js',
  './js/state.js',
  './js/i18n.js',
  './js/header.js',
  './js/neck.js',
  './js/box.js',
  './js/toolbar.js',
  './js/keys.js',
  './js/view-scale.js',
  './js/view-run.js',
  './js/view-prog.js',
  './js/chip-tap.js',
  './js/prog-files.js',
  './js/prog-play.js',
  './js/prog-practice.js',
  './js/bends.js',
  './js/prog-phone.js',
  './js/icons.js',
  './js/ui-kit.js',
  './js/musicxml.js',
  './manifest.webmanifest',
  './og-image.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then(c => c.addAll(CORE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches
      .keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Google Fonts: cache first, then the network.
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(
      caches.open(CACHE).then(c =>
        c.match(req).then(
          hit =>
            hit ||
            fetch(req).then(res => {
              c.put(req, res.clone());
              return res;
            }),
        ),
      ),
    );
    return;
  }
  if (url.origin !== location.origin) return;
  // Own files: network first, fall back to the cache when offline.
  e.respondWith(
    fetch(req)
      .then(res => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then(hit => hit || caches.match('./index.html'))),
  );
});
