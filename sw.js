/* Offline support. Everything that can change is asked for from the network
   first, so nobody sees an old score because of this file. Fonts and photos
   come from the cache. Other sites' requests are left alone. */
const CACHE = "cold-front-2";
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["./", "css/site.css", "img/favicon.svg"])).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  const keep = (r) => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))); } return r; };
  const still = /\.(woff2|webp|png|svg)$/.test(url.pathname);
  e.respondWith(still
    ? caches.match(e.request).then((hit) => hit || fetch(e.request).then(keep))
    : fetch(e.request).then(keep).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || (e.request.mode === "navigate" ? caches.match("./") : undefined) || Response.error()));
});
