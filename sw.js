/* Работа без интернета. Страница, скрипты и данные — сначала из сети (обновления видны сразу),
   без сети — из сохранённой копии. Картинки и шрифты — из копии, если они уже есть:
   заменили картинку под тем же именем — поднимите номер в MEDIA, иначе у игроков останется прежняя. */
"use strict";

const CORE = "gaider-core-v1", MEDIA = "gaider-media-v2";
const DATA_FILES = ["meta", "buildings", "techs", "armies", "heroes", "items", "guides", "events", "icons",
  "bonus", "score", "grow", "squad", "shops", "tower", "season", "ally", "changes", "extra", "boxes"].map(n => `data/${n}.json`);

// при установке: страница, все её скрипты и стили (по index.html) и данные
self.addEventListener("install", e => {
  e.waitUntil((async () => {
    const c = await caches.open(CORE);
    const page = await fetch("index.html", { cache: "reload" }).then(r => r.ok ? r.text() : "").catch(() => "");
    const assets = [...page.matchAll(/(?:src|href)="((?:js|css)\/[^"?#]+)"/g)].map(m => m[1]);
    const urls = ["./", "index.html", "manifest.json", "img/art-emblem.jpg", ...assets, ...DATA_FILES];
    await Promise.all(urls.map(u => c.add(new Request(u, { cache: "reload" })).catch(() => null)));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CORE && k !== MEDIA) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url);
  const own = u.origin === self.location.origin;
  const media = (own && /\/img\//.test(u.pathname)) || /^fonts\.(gstatic|googleapis)\.com$/.test(u.hostname);
  if (media) { e.respondWith(cacheFirst(r)); return; }
  if (own) e.respondWith(networkFirst(r));
});

async function cacheFirst(r) {
  const c = await caches.open(MEDIA);
  const hit = await c.match(r);
  if (hit) return hit;
  try {
    const res = await fetch(r);
    if (res.ok || res.type === "opaque") c.put(r, res.clone());
    return res;
  } catch (err) {
    return Response.error();
  }
}

// сеть, но не дольше 6 секунд, если есть сохранённая копия (плохой мобильный интернет)
async function networkFirst(r) {
  const c = await caches.open(CORE);
  // no-cache: сверяемся с сервером, иначе после обновления новая страница может получить старый скрипт из кэша браузера
  const net = fetch(r, { cache: "no-cache" }).then(res => { if (res.ok) c.put(r, res.clone()); return res; });
  net.catch(() => null);   // ответ мог прийти уже после копии
  const saved = async () => (await c.match(r, { ignoreSearch: true })) || (r.mode === "navigate" ? c.match("index.html") : null);
  try {
    return await Promise.race([net, new Promise((_, rej) => setTimeout(() => rej(new Error("slow")), 6000))]);
  } catch (err) {
    const hit = await saved();
    if (hit) return hit;
    try { return await net; } catch (e2) { return Response.error(); }
  }
}
