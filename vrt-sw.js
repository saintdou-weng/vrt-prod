/* VRT 生產平台 · 頁面快取 Service Worker（I61，2026-12-14）
   目的：網路慢（實測 3G 約 1 Mbps）時，第二次打開頁面直接用手機/電腦裡的上一份，不再等整頁重新下載；
   背景同時下載新版，下一次打開就是新版。
   只快取本站 /vrt-prod/ 的頁面，以及這些頁面用到的本站 js/css/字型/圖示（含 ac-admin/shared、PSJERP 共用程式）；不碰 Google Apps Script、Telegram、IndexedDB 資料。
   緊急關閉：把 KILL 改成 true 部署，所有裝置下次打開會自動移除這個快取。
   測試要拿最新版：網址加 ?nosw=1 */
const VER = 'vrt-sw-3';
const KILL = false;
const OK_EXT = /\.(html?|js|css|json|woff2?|ttf|png|svg|ico|webp)$/i;

self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('vrt-sw-') && (KILL || k !== VER)).map(k => caches.delete(k)));
    if (KILL) { await self.registration.unregister(); return; }
    await self.clients.claim();
  })());
});

function keyOf(req) {
  const u = new URL(req.url);
  // 頁面本身忽略 ?t= 之類的參數（同一頁共用一份快取）；js/css 保留 ?v= 版本號
  if (/\.html?$/i.test(u.pathname) || u.pathname.endsWith('/')) return u.origin + u.pathname;
  return u.href;
}

self.addEventListener('fetch', e => {
  if (KILL) return;
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin !== self.location.origin) return;
  if (u.searchParams.has('nosw')) return;
  const isPage = req.mode === 'navigate' || /\.html?$/i.test(u.pathname);
  // 頁面只限 /vrt-prod/；共用程式（ac-admin/shared、PSJERP、ac-hra-portal/shared 等本站 js/css）也一起快取
  if (isPage && !u.pathname.startsWith('/vrt-prod/')) return;
  if (!isPage && !OK_EXT.test(u.pathname)) return;
  if (!isPage && /\.json$/i.test(u.pathname) && !u.pathname.startsWith('/vrt-prod/')) return;
  if (/vrt-sw\.js$/.test(u.pathname)) return;

  e.respondWith((async () => {
    const cache = await caches.open(VER);
    const key = keyOf(req);
    const hit = await cache.match(key);
    const fresh = fetch(req.url, { cache: 'no-store', credentials: 'same-origin' }).then(res => {
      if (res && res.ok && res.type === 'basic' && !res.redirected) cache.put(key, res.clone()).catch(() => {});
      return res;
    });
    if (hit) { e.waitUntil(fresh.catch(() => {})); return hit; }
    return fresh;
  })());
});
