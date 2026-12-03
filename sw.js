// Service worker — hace que la app abra y calcule sin internet.
// ⚠️ Con CADA cambio que subas a GitHub, subí este número (v1 → v2 → v3…).
const VERSION = "v1";
const CACHE = "dg-" + VERSION;

const APP = [
  "/", "/index.html", "/registro.js", "/consejos.js", "/config.js", "/manifest.webmanifest",
  "/icons/icon-192.png", "/icons/icon-512.png", "/icons/apple-touch-icon.png",
  "/img/sinfin-pequeno.jpg", "/img/sinfin-mediano.jpg", "/img/sinfin-grande.jpg",
  "/img/sinfin-extragrande.jpg", "/img/disco-fino.jpg", "/img/disco-grueso.jpg", "/img/logo-dragur.png"
];
const FUENTES = "https://fonts.googleapis.com/css2?family=Archivo:wght@400;600;800;900&display=swap";
const ESPERA_RED = 4000; // con señal mala, a los 4 s usa lo guardado

self.addEventListener("install", (ev) => {
  ev.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(APP.map((u) => new Request(u, { cache: "reload" })));
    // Fuentes: la hoja de estilos y los archivos de letra que usa.
    try {
      const r = await fetch(FUENTES);
      const css = await r.clone().text();
      await c.put(FUENTES, r);
      const urls = [...css.matchAll(/url\((https:[^)]+)\)/g)].map((m) => m[1]);
      await Promise.all(urls.map((u) => c.add(u).catch(() => {})));
    } catch {}
    self.skipWaiting();
  })());
});

self.addEventListener("activate", (ev) => {
  ev.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("dg-") && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

// Con internet: busca lo nuevo y lo guarda. Sin internet (o muy lento): usa lo guardado.
async function redPrimero(req, clave) {
  const c = await caches.open(CACHE);
  const red = fetch(req).then((r) => { if (r.ok) c.put(clave || req, r.clone()); return r; });
  const guardado = await c.match(clave || req, { ignoreSearch: true });
  if (!guardado) return red;
  const tiempo = new Promise((ok) => setTimeout(() => ok(guardado), ESPERA_RED));
  return Promise.race([red.catch(() => guardado), tiempo]);
}

// Librerías y fuentes (no cambian): usa lo guardado y si falta lo baja.
async function guardadoPrimero(req) {
  const c = await caches.open(CACHE);
  const g = await c.match(req);
  if (g) return g;
  const r = await fetch(req);
  if (r.ok || r.type === "opaque") c.put(req, r.clone());
  return r;
}

self.addEventListener("fetch", (ev) => {
  const req = ev.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin === location.origin) {
    if (url.pathname.startsWith("/admin")) return;              // el panel siempre por internet
    if (req.mode === "navigate") return ev.respondWith(redPrimero(req, "/"));
    return ev.respondWith(redPrimero(req));
  }
  if (url.hostname === "cdn.jsdelivr.net" || url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    return ev.respondWith(guardadoPrimero(req));
  }
  // Supabase (cuentas, registro, consejos) va siempre por internet.
});
