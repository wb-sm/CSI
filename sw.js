/* =================================================================
 * CSI Service Worker
 * -----------------------------------------------------------------
 * Cache stale-while-revalidate: tampilan dari cache browser (instan),
 * lalu di-update di belakang layar.
 *
 * Panggilan API GAS (/exec) SELALU dari jaringan (jangan di-cache
 * agar data selalu segar). Library CDN dan aset statis boleh cache
 * panjang.
 *
 * Untuk mengganti versi: naikkan nomor CACHE_VERSION di bawah ini.
 * Lama akan dihapus, baru dibuat otomatis.
 * ================================================================= */

const CACHE_VERSION = 'csi-v1';
const CACHE_NAME = CACHE_VERSION + '-shell';
const SHELL_ASSETS = [
  './',
  './index.html',
  './config.js'
];
// CDN library laporan: dicache panjang (immutable, versi di URL)
const CDN_HOSTS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(SHELL_ASSETS);
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (names) {
      return Promise.all(names.filter(function (n) { return n !== CACHE_NAME && !n.startsWith(CACHE_VERSION); }).map(function (n) { return caches.delete(n); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);

  // 1) API GAS dan panggilan dinamis: JANGAN cache, selalu jaringan.
  if (url.pathname.endsWith('/exec') || url.hostname.indexOf('script.google.com') >= 0) return;

  // 2) CDN library: cache-first, panjang
  if (CDN_HOSTS.indexOf(url.hostname) >= 0) {
    event.respondWith(
      caches.open(CACHE_VERSION + '-cdn').then(function (cache) {
        return cache.match(req).then(function (hit) {
          if (hit) return hit;
          return fetch(req).then(function (res) {
            if (res && res.ok) cache.put(req, res.clone());
            return res;
          }).catch(function () { return hit; });
        });
      })
    );
    return;
  }

  // 3) Same-origin (index.html, config.js, sw.js lain): stale-while-revalidate
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(CACHE_NAME).then(function (cache) {
        return cache.match(req).then(function (hit) {
          var net = fetch(req).then(function (res) {
            if (res && res.ok) cache.put(req, res.clone());
            return res;
          }).catch(function () { return hit; });
          return hit || net;
        });
      })
    );
  }
});
