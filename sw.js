
const CACHE_NAME = 'sh-sale-rep-offline-v3';

const BASE_URL = new URL('./', self.location.href);

const INDEX_URL = new URL('index.html', BASE_URL).href;
const HOME_URL = BASE_URL.href;

// New Way & Outlet module files
const WAY_OUTLET_CSS = new URL(
  'css/way-outlet.css',
  BASE_URL
).href;

const WAY_OUTLET_JS = new URL(
  'js/way-outlet.js',
  BASE_URL
).href;

// All app files for offline support
const APP_FILES = [
  HOME_URL,
  INDEX_URL,
  WAY_OUTLET_CSS,
  WAY_OUTLET_JS
];


// INSTALL
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async cache => {

      for (const url of APP_FILES) {
        try {
          const response = await fetch(url, {
            cache: 'reload'
          });

          if (response.ok) {
            await cache.put(url, response);
            console.log('Cached:', url);
          }

        } catch (error) {
          console.log('Cache skipped:', url);
        }
      }

    }).then(() => self.skipWaiting())
  );
});


// ACTIVATE
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key =>
            key.startsWith('sh-sale-rep-') &&
            key !== CACHE_NAME
          )
          .map(key => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});


// FETCH
self.addEventListener('fetch', event => {

  const request = event.request;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Only handle this app's own domain
  if (url.origin !== self.location.origin) return;


  // Navigation requests
  if (request.mode === 'navigate') {

    event.respondWith(
      fetch(request).then(response => {

        if (response.ok) {
          const copy = response.clone();

          caches.open(CACHE_NAME).then(cache => {
            cache.put(request, copy);
          });
        }

        return response;

      }).catch(async () => {

        const cache = await caches.open(CACHE_NAME);

        return (
          await cache.match(request) ||
          await cache.match(HOME_URL) ||
          await cache.match(INDEX_URL) ||
          new Response(
            'SH SALE REP PRO is offline. Please open the app once while connected to the internet.',
            {
              status: 503,
              headers: {
                'Content-Type': 'text/plain; charset=utf-8'
              }
            }
          )
        );

      })
    );

    return;
  }


  // Cache first for local resources
  event.respondWith(
    caches.match(request).then(async cached => {

      if (cached) return cached;

      try {

        const response = await fetch(request);

        if (response.ok) {
          const copy = response.clone();

          caches.open(CACHE_NAME).then(cache => {
            cache.put(request, copy);
          });
        }

        return response;

      } catch (error) {

        return new Response('', {
          status: 503
        });

      }

    })
  );

});
