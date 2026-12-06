const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const serviceWorkerSource = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');

function basicResponse(body, status) {
  const responseStatus = status || 200;
  return {
    ok: responseStatus >= 200 && responseStatus < 300,
    status: responseStatus,
    statusText: '',
    type: 'basic',
    headers: new Headers(),
    clone: function() { return basicResponse(body, responseStatus); },
    text: async function() { return body; },
    arrayBuffer: async function() { return new TextEncoder().encode(body).buffer; }
  };
}

function runFetchHandler(networkFetch, cachedResponse, shouldFailCacheWrite) {
  const handlers = {};
  const cacheWrites = [];
  const messages = [];
  let cacheContent = cachedResponse;
  const context = {
    URL,
    Headers,
    Response,
    TextEncoder,
    Promise,
    fetch: networkFetch,
    self: {
      location: { origin: 'https://guide.example' },
      addEventListener: function(name, handler) { handlers[name] = handler; },
      clients: {
        matchAll: async function() {
          return [{ postMessage: function(message) { messages.push(message); } }];
        }
      }
    },
    caches: {
      match: async function() { return cacheContent; },
      open: async function() {
        return {
          put: async function(request, response) {
            cacheWrites.push({ request: request, response: response });
            if (shouldFailCacheWrite) throw new Error('cache storage unavailable');
            cacheContent = response;
          }
        };
      }
    }
  };
  vm.runInNewContext(serviceWorkerSource, context);

  let responsePromise;
  handlers.fetch({
    request: { method: 'GET', url: 'https://guide.example/data/schemes.json' },
    respondWith: function(promise) { responsePromise = promise; }
  });
  return responsePromise.then(function(response) {
    return {
      response: response,
      cacheWrites: cacheWrites,
      messages: messages,
      getCacheContent: function() { return cacheContent; }
    };
  });
}

test('uses previous cached content after a failed refresh without overwriting it', async function() {
  const previous = new Response('previous verified data');
  const result = await runFetchHandler(
    async function() { throw new Error('network unavailable'); },
    previous
  );

  assert.equal(await result.response.text(), 'previous verified data');
  assert.equal(result.response.headers.get('X-Offline-Cache'), 'true');
  assert.equal(result.cacheWrites.length, 0);
});

test('does not replace cached content with an unsuccessful HTTP response', async function() {
  const previous = new Response('previous verified data');
  const result = await runFetchHandler(
    async function() { return basicResponse('upstream error', 503); },
    previous
  );

  assert.equal(await result.response.text(), 'previous verified data');
  assert.equal(result.response.headers.get('X-Offline-Cache'), 'true');
  assert.equal(result.cacheWrites.length, 0);
});

test('caches successful network responses and serves them as fresh', async function() {
  const result = await runFetchHandler(
    async function() { return basicResponse('new data'); },
    new Response('old data')
  );

  assert.equal(await result.response.text(), 'new data');
  assert.equal(result.response.headers.get('X-Offline-Cache'), null);
  assert.equal(result.cacheWrites.length, 1);
});

test('serves fresh network data but preserves old offline data when cache storage fails', async function() {
  const previous = new Response('previous verified data');
  const result = await runFetchHandler(
    async function() { return basicResponse('new network data'); },
    previous,
    true
  );

  assert.equal(await result.response.text(), 'new network data');
  assert.equal(await result.getCacheContent().text(), 'previous verified data');
  assert.deepEqual(result.messages.map(function(message) { return message.type; }), ['CACHE_UPDATE_FAILED']);
});
