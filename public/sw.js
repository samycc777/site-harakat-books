// Service Worker for mashkula.com (stamped by scripts/sync.py)
const SHELL_VERSION = '28c7b2fee0';
const SHELL_CACHE = 'km-shell-' + SHELL_VERSION;
const BOOKS_CACHE = 'km-books-v1';
// VerbAce dictionary (/verbace.js + /dict/*): runtime-cached on demand, NEVER precached on install
const DICT_CACHE = 'km-dict-v1';
const ON_DEMAND = (url) => {
  const p = String(url).split('?')[0];
  return p === '/verbace.js' || p.startsWith('/dict/');
};
const SHELL_ASSETS = ["/", "/catalog.json", "/manifest.webmanifest", "/site.css?v=409b14af", "/account.js?v=c461b647", "/beginner.js?v=d95f4fff", "/exercises.js?v=81e054a9", "/i18n.js?v=c183187b", "/notes.js?v=c096fe16", "/offline.js?v=cc70a556", "/progress.js?v=97a78fbb", "/reader.js?v=926dc864", "/report.js?v=ddb5b1d9", "/theme.js?v=db7a0148", "/toc.js?v=27ed3828", "/fonts/Amiri-Bold-rare.woff2", "/fonts/Amiri-Bold.woff2", "/fonts/Amiri-Regular-rare.woff2", "/fonts/Amiri-Regular.woff2", "/fonts/Kitab-Bold.woff2", "/fonts/Kitab-Regular.woff2", "/fonts/LotusLinotype-Light.woff2?v=3", "/fonts/ScheherazadeNew-Bold.woff2", "/fonts/ScheherazadeNew-Regular.woff2", "/fonts/ThuluthDecorated.woff2", "/fonts/UthmanTahaNaskh-Bold.woff2", "/fonts/UthmanTahaNaskh-Regular.woff2", "/fonts/XBZar-Bold.woff2", "/fonts/XBZar-Regular.woff2", "/icons/apple-touch-icon.png", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/icon-maskable-512.png", "/icons/icon.svg"];
const SHELL_BY_PATH = new Map(
  SHELL_ASSETS.map((u) => [String(u).split('?')[0], u])
);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(async (cache) => {
      await Promise.allSettled(
        SHELL_ASSETS.filter((url) => !ON_DEMAND(url)).map((url) =>
          fetch(url, { cache: 'reload' }).then((res) => {
            if (res && res.ok) return cache.put(url, res);
          })
        )
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k.startsWith('km-shell-') && k !== SHELL_CACHE)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

function canonicalPageUrl(url) {
  let p = url.pathname;
  if (p.endsWith('/index.html')) p = p.slice(0, -10);
  if (!p.endsWith('/') && !p.includes('.')) p += '/';
  return new URL(p, self.location.origin).href;
}

function offlineFallbackResponse() {
  const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>دُونَ إِنْتَرْنِت | كُتُبٌ مَشْكُولَةٌ</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:1.5rem;background:#f6f8fa;color:#0f172a;font-family:"Lotus Linotype","Amiri",Georgia,serif;text-align:center}
.box{max-width:26rem;background:#fff;border:1px solid #d0d7e2;border-radius:16px;padding:1.6rem 1.4rem;box-shadow:0 4px 20px rgba(15,23,42,.08)}
h1{margin:0 0 .6rem;font-size:1.55rem;color:#0f4c5c}
p{margin:0 0 1.2rem;line-height:1.9;color:#475569;font-size:1.08rem}
a{display:inline-block;padding:.45rem 1.3rem;border-radius:10px;background:#0f4c5c;color:#fff;text-decoration:none;font-weight:700;font-size:1.05rem}
</style>
</head>
<body>
<div class="box">
  <h1>هَذَا الْكِتَابُ غَيْرُ مَحْفُوظٍ دُونَ إِنْتَرْنِت</h1>
  <p>لَمْ يَتِمَّ تَحْمِيلُ هَذِهِ الصَّفْحَةِ مَحَلِّيًّا بَعْدُ. عُدْ إِلَى الصَّفْحَةِ الرَّئِيسِيَّةِ لِفَتْحِ كُتُبِكَ الْمَحْفُوظَةِ.</p>
  <a href="/">الْعَوْدَةُ إِلَى الْمَكْتَبَةِ</a>
</div>
</body>
</html>`;
  return new Response(html, {
    status: 503,
    headers: { 'Content-Type': 'text/html; charset=utf-8' }
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const path = url.pathname;
  // Never intercept API, legacy PDFs, dev tools, or the SW itself
  if (
    path.startsWith('/api/') ||
    path.startsWith('/pdf/') ||
    path.startsWith('/dev/') ||
    path === '/sw.js'
  ) {
    return;
  }

  // catalog.json: network-first so new books appear quickly, fallback to cache offline
  if (path === '/catalog.json') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((c) => c.put('/catalog.json', copy));
          }
          return res;
        })
        .catch(() => caches.match('/catalog.json'))
    );
    return;
  }

  // VerbAce dictionary shards (/dict/ix, /dict/e): immutable-ish, cache-first, filled lazily on lookup
  if (path.startsWith('/dict/') && path !== '/dict/meta.json') {
    event.respondWith(
      caches.open(DICT_CACHE).then(async (cache) => {
        const hit = await cache.match(url.pathname);
        if (hit) return hit;
        const res = await fetch(req);
        if (res && res.ok) cache.put(url.pathname, res.clone());
        return res;
      })
    );
    return;
  }

  // /verbace.js and /dict/meta.json: stale-while-revalidate (instant + offline-capable, refreshed in background)
  if (path === '/verbace.js' || path === '/dict/meta.json') {
    event.respondWith(
      caches.open(DICT_CACHE).then(async (cache) => {
        const hit = await cache.match(url.pathname);
        const net = fetch(req).then((res) => {
          if (res && res.ok) cache.put(url.pathname, res.clone());
          return res;
        });
        if (hit) { net.catch(() => {}); return hit; }
        return net;
      })
    );
    return;
  }

  // Static shell assets (fonts, CSS, JS, icons, manifest): exact cache-first; upgrade old ?v= hashes from offline-cached pages to current SHELL_CACHE; fetch newer ?v= hashes online
  if (
    path.startsWith('/fonts/') ||
    path.startsWith('/icons/') ||
    path.endsWith('.css') ||
    path.endsWith('.js') ||
    path === '/manifest.webmanifest'
  ) {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const currentUrl = SHELL_BY_PATH.get(path);
        if (currentUrl && req.referrer) {
          try {
            const refUrl = new URL(req.referrer);
            if (refUrl.origin === self.location.origin) {
              const booksCache = await caches.open(BOOKS_CACHE);
              if (await booksCache.match(canonicalPageUrl(refUrl))) {
                const latest = await cache.match(currentUrl);
                if (latest) return latest;
              }
            }
          } catch (_) {}
        }
        try {
          const res = await fetch(req);
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        } catch (_) {
          const fallback =
            (currentUrl && (await cache.match(currentUrl))) ||
            (await cache.match(req, { ignoreSearch: true }));
          return fallback || new Response('', { status: 504 });
        }
      })
    );
    return;
  }

  // Exercise answer keys: cache-first in BOOKS_CACHE
  if (path.startsWith('/exercises/')) {
    event.respondWith(
      caches.open(BOOKS_CACHE).then(async (cache) => {
        const hit = await cache.match(url.pathname);
        if (hit) return hit;
        const res = await fetch(req);
        if (res && res.ok) cache.put(url.pathname, res.clone());
        return res;
      })
    );
    return;
  }

  // Navigation / HTML pages
  const isNav = req.mode === 'navigate' || path.endsWith('/') || path.endsWith('.html');
  if (!isNav) return;

  const key = canonicalPageUrl(url);

  // Home page: network-first (short race) with instant cache fallback offline
  if (url.pathname === '/' || url.pathname === '/index.html') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((c) => c.put('/', copy));
          }
          return res;
        })
        .catch(() => caches.match('/').then((r) => r || offlineFallbackResponse()))
    );
    return;
  }

  // Book & author pages: serve from BOOKS_CACHE immediately if saved (revalidating in background when online), else network with offline fallback
  let revalidateDone;
  const revalidatePromise = new Promise((resolve) => { revalidateDone = resolve; });
  event.waitUntil(revalidatePromise);
  event.respondWith(
    caches.open(BOOKS_CACHE).then(async (cache) => {
      const cached = await cache.match(key);
      if (cached) {
        fetch(req, { cache: 'no-cache' })
          .then((res) => {
            if (res && res.ok) return cache.put(key, res);
          })
          .catch(() => {})
          .finally(revalidateDone);
        return cached;
      }
      revalidateDone();
      try {
        return await fetch(req);
      } catch (_) {
        return offlineFallbackResponse();
      }
    }).catch((err) => {
      revalidateDone();
      throw err;
    })
  );
});
