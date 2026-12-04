var CACHE_NAME = 'scholarship-site-v3';
var APP_SHELL = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './data/schemes.json',
  './data/official-listings.json'
];

self.addEventListener('install', function(event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function(cache) {
        return cache.addAll(APP_SHELL);
      })
      .then(function() {
        return self.skipWaiting();
      })
  );
});

self.addEventListener('activate', function(event) {
  event.waitUntil(
    caches.keys()
      .then(function(cacheNames) {
        return Promise.all(cacheNames.map(function(cacheName) {
          if (cacheName.indexOf('scholarship-site-') === 0 && cacheName !== CACHE_NAME) {
            return caches.delete(cacheName);
          }
        }));
      })
      .then(function() {
        return self.clients.claim();
      })
  );
});

self.addEventListener('fetch', function(event) {
  var request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  if (new URL(request.url).pathname.endsWith('/data/official-listings.json')) {
    event.respondWith(
      fetch(request).then(
        function(response) {
          if (!response.ok || response.type !== 'basic') return response;

          return caches.open(CACHE_NAME).then(function(cache) {
            return cache.put(request, response.clone()).then(function() {
              return response;
            });
          });
        },
        function(error) {
          return caches.match(request).then(function(cachedResponse) {
            if (cachedResponse) return cachedResponse;
            throw error;
          });
        }
      )
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(function(cachedResponse) {
      if (cachedResponse) return cachedResponse;

      return fetch(request).then(function(response) {
        if (!response.ok || response.type !== 'basic') return response;

        return caches.open(CACHE_NAME).then(function(cache) {
          return cache.put(request, response.clone()).then(function() {
            return response;
          });
        });
      });
    })
  );
});
