// Service worker: lets the installed game open with no internet.
// vite.config.ts fills in the two placeholders below at build time.
const VERSION = '__VERSION__';
const ASSETS = '__ASSETS__';
const CACHE = `coral-cove-${VERSION}`;
const FONT_CACHE = 'coral-cove-fonts';
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('coral-cove-') && key !== CACHE && key !== FONT_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// Page loads: try the network first so a new version shows up straight away,
// and fall back to the saved copy when offline or the connection stalls.
async function pageResponse(request) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match('/');
  const fromNetwork = fetch(request).then((response) => {
    if (response.ok) cache.put('/', response.clone());
    return response;
  });
  if (!saved) return fromNetwork;
  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), 3500));
  try {
    return (await Promise.race([fromNetwork, timeout])) || saved;
  } catch {
    return saved;
  }
}

// Built files have their contents in their names, so a saved copy never goes stale.
async function assetResponse(request) {
  const cache = await caches.open(CACHE);
  // Some servers mark files as varying by Origin; the saved copy is right either way.
  const saved = await cache.match(request, { ignoreVary: true });
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

// Fonts: use the saved copy at once and refresh it in the background.
async function fontResponse(request) {
  const cache = await caches.open(FONT_CACHE);
  const saved = await cache.match(request);
  const fromNetwork = fetch(request)
    .then((response) => {
      if (response.ok || response.type === 'opaque') cache.put(request, response.clone());
      return response;
    })
    .catch(() => saved || Response.error());
  return saved || fromNetwork;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (FONT_HOSTS.includes(url.hostname)) {
    event.respondWith(fontResponse(request));
  } else if (url.origin === self.location.origin) {
    if (url.pathname === '/sw.js') return;
    event.respondWith(request.mode === 'navigate' ? pageResponse(request) : assetResponse(request));
  }
});
