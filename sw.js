var CACHE_NAME = 'nammascholar-v1';
var APP_SHELL = [
  './',
  './index.html',
  './style.css',
  './matcher.js',
  './dashboard-helpers.js',
  './app.js',
  './locales/kn.json',
  './data/schemes.json',
  './data/official-listings.json'
];

function notifyCacheUpdateFailure() {
  return self.clients.matchAll().then(function(clients) {
    clients.forEach(function(client) {
      client.postMessage({ type: 'CACHE_UPDATE_FAILED' });
    });
  }).catch(function(error) {
    console.error('Could not report an offline-cache update failure:', error);
  });
}

function markAsCached(response) {
  var headers = new Headers(response.headers);
  headers.set('X-Offline-Cache', 'true');
  return response.arrayBuffer().then(function(body) {
    return new Response(body, {
      status: response.status,
      statusText: response.statusText,
      headers: headers
    });
  });
}

function useCachedResponse(request, fallbackResponse) {
  return caches.match(request).then(function(cachedResponse) {
    if (!cachedResponse) return fallbackResponse;
    return markAsCached(cachedResponse);
  });
}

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
          if ((cacheName.indexOf('nammascholar-') === 0 ||
              cacheName.indexOf('scholarship-site-') === 0) && cacheName !== CACHE_NAME) {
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

  event.respondWith(
    fetch(request).then(function(response) {
      if (!response.ok || response.type !== 'basic') {
        return useCachedResponse(request, response);
      }

      return caches.open(CACHE_NAME).then(function(cache) {
        return cache.put(request, response.clone())
          .catch(function() {
            return notifyCacheUpdateFailure();
          })
          .then(function() {
            return response;
          });
      }).catch(function() {
        return notifyCacheUpdateFailure().then(function() {
          return response;
        });
      });
    }).catch(function(error) {
      return useCachedResponse(request, null).then(function(cachedResponse) {
        if (cachedResponse) return cachedResponse;
        throw error;
      });
    })
  );
});
