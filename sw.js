const REVISION = '20261221-g';
const PREFIX = 'naramotion-offline-';
const CACHE = PREFIX + REVISION;
const COMPLETE = new URL('__offline_ready__', self.registration.scope).href;
const origin = self.location.origin;
let savedCache;
let preparation;

self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// Retain the last complete download until the current revision is prepared.
async function readyCache() {
  const names = (await caches.keys()).filter((name) => name.startsWith(PREFIX));
  // Cache names are returned in creation order. Always prefer this revision.
  names.reverse();
  if (names.includes(CACHE)) names.unshift(...names.splice(names.indexOf(CACHE), 1));
  for (const name of names) {
    const cache = await caches.open(name);
    if (await cache.match(COMPLETE)) return { name, cache };
  }
  return null;
}

function getReadyCache() {
  return savedCache ??= readyCache();
}

async function report(message) {
  for (const client of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) {
    client.postMessage(message);
  }
}

async function prepare() {
  const manifestURL = new URL('offline-assets.json', self.registration.scope);
  const response = await fetch(manifestURL, { cache: 'no-store' });
  if (!response.ok) throw new Error('The download list is unavailable.');
  const manifest = await response.json();
  if (manifest.revision !== REVISION) throw new Error('A new website version is available. Reload and try again.');
  const previousNames = await caches.keys();
  const cache = await caches.open(CACHE);
  const urls = [...manifest.core, ...manifest.extra, ...manifest.external, ...manifest.fonts]
    .map((path) => new URL(path, self.registration.scope).href);
  // The optional field recordings are available only in the local development copy.
  if (['localhost', '127.0.0.1', '[::1]'].includes(self.location.hostname)) {
    const footageURL = new URL('assets/research/local-footage/manifest.json', self.registration.scope).href;
    const footageResponse = await fetch(footageURL, { cache: 'no-store' });
    if (footageResponse.ok) {
      const clips = await footageResponse.json();
      urls.push(footageURL);
      for (const id of ['pendet', 'saman', 'piring']) {
        if (clips[id]) {
          for (const suffix of ['jpg', 'mp4']) urls.push(new URL(`assets/research/local-footage/${id}.${suffix}`, self.registration.scope).href);
        }
      }
    }
    const productURL = new URL('assets/research/local-footage/product-demo.json', self.registration.scope).href;
    const productResponse = await fetch(productURL, { cache: 'no-store' });
    if (productResponse.ok) {
      const product = await productResponse.json();
      urls.push(productURL);
      const files = new Set([product.video, product.poster, ...Object.values(product.chapters || {})]);
      for (const file of files) {
        if (typeof file === 'string' && /^mentor-[a-z-]+\.(jpg|mp4)$/.test(file)) {
          urls.push(new URL('assets/research/local-footage/' + file, self.registration.scope).href);
        }
      }
    }
  }
  const fontURLs = new Set(manifest.fonts);
  const known = new Set(urls);
  let done = 0;
  const failed = [];

  // Fetch explicit public resources only. Store complete media files for Range requests.
  async function download(url) {
    let result = await cache.match(url);
    if (!result) {
      // Temporary connection failures must not force the entire pack to be downloaded again.
      for (let attempt = 0; attempt < 3; attempt++) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 90000);
        try {
          result = await fetch(url, { cache: 'reload', credentials: 'omit', signal: controller.signal });
          if (!result.ok || result.status === 206) throw new Error('HTTP ' + result.status);
          await cache.put(url, result.clone());
          break;
        } catch (error) {
          if (attempt === 2 || error.name === 'QuotaExceededError') throw error;
          await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
        } finally {
          clearTimeout(timeout);
        }
      }
    }
    if (fontURLs.has(url)) {
      const css = await result.text();
      for (const match of css.matchAll(/url\((['"]?)(https:\/\/fonts\.gstatic\.com\/[^)'"\s]+)\1\)/g)) {
        if (!known.has(match[2])) { known.add(match[2]); urls.push(match[2]); }
      }
    }
  }

  for (let i = 0; i < urls.length; i += 6) {
    await Promise.all(urls.slice(i, i + 6).map(async (url) => {
      try { await download(url); done++; }
      catch (error) { failed.push({ path: new URL(url).pathname, error: error.name }); }
    }));
    await report({ type: 'offline-progress', done, total: urls.length, failed: failed.length });
  }
  if (failed.length) {
    console.warn('Offline download incomplete:', failed);
    if (failed.some((entry) => entry.error === 'QuotaExceededError')) throw new Error('There is not enough browser storage to save the presentation.');
    throw new Error(`${failed.length} files could not be saved. Retry to finish the remaining downloads.`);
  }
  await cache.put(COMPLETE, new Response(REVISION));
  savedCache = Promise.resolve({ name: CACHE, cache });
  for (const name of previousNames) {
    if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
  }
  await report({ type: 'offline-ready', revision: REVISION });
}

self.addEventListener('message', (event) => {
  if (event.data?.type === 'offline-status') {
    event.waitUntil(getReadyCache().then((ready) => event.source.postMessage({
      type: 'offline-status', ready: ready?.name === CACHE, older: !!ready && ready.name !== CACHE, preparing: !!preparation,
    })));
  } else if (event.data?.type === 'offline-prepare') {
    if (!preparation) {
      preparation = prepare().catch((error) => report({ type: 'offline-error', message: error.message }))
        .finally(() => { preparation = null; });
    }
    event.waitUntil(preparation);
  }
});

function savedURL(request) {
  const url = new URL(request.url);
  if (url.origin === origin) {
    if (url.pathname === '/') url.pathname = '/index.html';
    // Query strings on static files are used for versioning and camera/intro options.
    url.search = '';
  }
  return url.href;
}

async function mediaRange(request, response) {
  const range = request.headers.get('Range');
  if (!range) return response;
  const body = await response.blob();
  const length = body.size;
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  const start = match && match[1] ? Number(match[1]) : Math.max(0, length - Number(match?.[2] || 0));
  const end = match && match[1] && match[2] ? Math.min(length - 1, Number(match[2])) : length - 1;
  if (!match || (!match[1] && !match[2]) || start >= length || end < start) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${length}` } });
  }
  return new Response(body.slice(start, end + 1), { status: 206, headers: {
    'Content-Type': response.headers.get('Content-Type') || body.type,
    'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${length}`,
    'Content-Length': String(end - start + 1),
  } });
}

async function withOfflineFallback(request, library) {
  const ready = await getReadyCache();
  const cached = ready && await ready.cache.match(savedURL(request));
  if (!cached) return fetch(request);
  // Third-party dependencies are version-pinned, so the saved copies also
  // work immediately on Wi-Fi networks with poor upstream connectivity.
  if (library || self.navigator.onLine === false) return mediaRange(request, cached);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const response = await fetch(request, { signal: controller.signal });
    if (response.status >= 500 || (request.headers.has('Range') && response.status === 200)) return mediaRange(request, cached);
    return response;
  }
  catch { return mediaRange(request, cached); }
  finally { clearTimeout(timer); }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const local = url.origin === origin && (/^\/(assets|js|css)\//.test(url.pathname) || /^\/(index\.html|arena\.html|museum\.html|ekosistem\.html|404\.html)?$/.test(url.pathname));
  const library = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com', 'storage.googleapis.com', 'www.gstatic.com'].includes(url.hostname);
  if (local || library) event.respondWith(withOfflineFallback(request, library));
});
