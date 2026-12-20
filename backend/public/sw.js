/* সার্ভিস ওয়ার্কার: অ্যাপ দ্রুত খোলার জন্য ক্যাশ। নতুন ডিপ্লয়ের পরের বার খোলায় আপডেট চলে আসে (stale-while-revalidate)। */
const V = 'fa-v4';
const STATIC = /\.(?:js|css|woff2|jpg|png|webmanifest)$/;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

async function swr(req) {
  const c = await caches.open(V); const hit = await c.match(req);
  const net = fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit);
  return hit || net;
}
async function cacheFirst(req) {
  const c = await caches.open(V); const hit = await c.match(req); if (hit) return hit;
  const r = await fetch(req); if (r.ok) c.put(req, r.clone()); return r;
}
async function netFirst(req) {
  const c = await caches.open(V);
  try { const r = await fetch(req); if (r.ok) c.put(req, r.clone()); return r; } catch (e) { const hit = await c.match(req); if (hit) return hit; throw e; }
}
self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url); if (u.origin !== location.origin) return;
  if (r.mode === 'navigate') return e.respondWith(netFirst(r));                                // পেজ সবসময় সর্বশেষ; নেট না থাকলে ক্যাশ
  if (u.pathname.startsWith('/api/public/media/')) return e.respondWith(cacheFirst(r));       // ছবি বদলায় না (আইডি অনুযায়ী)
  if (/^\/api\/public\/(home|classes|notices)$/.test(u.pathname)) return e.respondWith(netFirst(r));
  if (u.pathname.startsWith('/api/')) return;                                                  // ব্যক্তিগত ডেটা কখনো ক্যাশ হয় না
  if (STATIC.test(u.pathname)) return e.respondWith(swr(r));
});
