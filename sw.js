const CACHE_NAME = 'sh-sale-rep-offline-v76';
const BASE_URL = new URL('./', self.location.href);
const INDEX_URL = new URL('index.html', BASE_URL).href;
const HOME_URL = BASE_URL.href;

const APP_FILES = [
  HOME_URL,
  INDEX_URL,
  new URL('manifest.json', BASE_URL).href,
  new URL('css/way-outlet.css', BASE_URL).href,
  new URL('js/way-outlet-core.js', BASE_URL).href,
  new URL('js/way-outlet-map.js', BASE_URL).href,
  new URL('js/way-outlet-stock.js', BASE_URL).href,
  new URL('js/way-outlet-ui.js', BASE_URL).href,
  new URL('Logo.png', BASE_URL).href,
  new URL('background.jpg', BASE_URL).href,
  new URL('css%20bg.jpg', BASE_URL).href,
  new URL('Header%20a.png', BASE_URL).href,
  new URL('Header%20O.png', BASE_URL).href,
  new URL('O%20way%20list.png', BASE_URL).href,
  new URL('A%20way%20list.jpg', BASE_URL).href,
  new URL('img1o.png', BASE_URL).href,
  new URL('img2a.png', BASE_URL).href,
  new URL('img3o.png', BASE_URL).href,
  new URL('img4a.png', BASE_URL).href,
  new URL('select Area.png', BASE_URL).href,
  new URL('O Area.png', BASE_URL).href,
  new URL('A Area.png', BASE_URL).href,
  new URL('O1 area.png', BASE_URL).href,
  new URL('O2 area.png', BASE_URL).href,
  new URL('O3 area.png', BASE_URL).href,
  new URL('O4 area.png', BASE_URL).href,
  new URL('A1 area.jpg', BASE_URL).href,
  new URL('A2 area.jpg', BASE_URL).href,
  new URL('A3 area.jpg', BASE_URL).href,
  new URL('A4 area.jpg', BASE_URL).href
];

function isMediaOrAsset(pathname) {
  return /\.(png|jpe?g|webp|gif|svg|css|js|json|woff2?)$/i.test(pathname);
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(APP_FILES.map(async url => {
      try {
        const response = await fetch(url, { cache: 'reload' });
        if (response.ok) await cache.put(url, response);
      } catch (_) {}
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter(key => key.startsWith('sh-sale-rep-') && key !== CACHE_NAME)
        .map(key => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

async function fetchWithTimeout(request, timeoutMs = 3000) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const init = {
      credentials: request.credentials,
      redirect: request.redirect
    };
    if (controller) init.signal = controller.signal;
    return await fetch(request.url, init);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cachedPage =
        (await cache.match(request, { ignoreSearch: true })) ||
        (await cache.match(INDEX_URL)) ||
        (await cache.match(HOME_URL));

      if (cachedPage) {
        event.waitUntil((async () => {
          try {
            const fresh = await fetchWithTimeout(request, 3000);
            if (fresh && fresh.ok) {
              await cache.put(INDEX_URL, fresh.clone());
              await cache.put(HOME_URL, fresh.clone());
            }
          } catch (_) {}
        })());
        return cachedPage;
      }

      try {
        const fresh = await fetchWithTimeout(request, 3000);
        if (fresh && fresh.ok) {
          cache.put(INDEX_URL, fresh.clone()).catch(() => {});
          cache.put(HOME_URL, fresh.clone()).catch(() => {});
          return fresh;
        }
      } catch (_) {}

      return new Response(
        'SH SALE REP PRO is offline. Please open once with internet.',
        { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }
      );
    })());
    return;
  }

  if (isMediaOrAsset(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request, { ignoreSearch: true });
      if (cached) {
        event.waitUntil((async () => {
          try {
            const networkResponse = await fetchWithTimeout(request, 4000);
            if (networkResponse && networkResponse.ok) {
              await cache.put(request, networkResponse.clone());
            }
          } catch (_) {}
        })());
        return cached;
      }

      try {
        const networkResponse = await fetchWithTimeout(request, 4000);
        if (networkResponse && networkResponse.ok) {
          cache.put(request, networkResponse.clone()).catch(() => {});
          return networkResponse;
        }
      } catch (_) {}

      return new Response('', { status: 503 });
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const networkResponse = await fetchWithTimeout(request, 4000);
      if (networkResponse && networkResponse.ok) {
        cache.put(request, networkResponse.clone()).catch(() => {});
        return networkResponse;
      }
    } catch (_) {}
    return new Response('', { status: 503 });
  })());
});
