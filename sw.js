// Service worker: lo que el juego descarga se queda guardado en el móvil.
//   · páginas (HTML): primero la red, sin caché del navegador (así siempre llega la última versión); sin red, la guardada
//   · todo lo demás (JS, texturas, modelos, sonidos): lo guardado al momento y, por detrás, se actualiza
//     desde la red. Los JS y CSS llevan ?v=<versión> al publicar, así que una versión nueva son URLs nuevas.
// Con esto, si una carga falla a medias, el reintento solo baja lo que faltaba; y la segunda partida en el
// mismo móvil arranca sin esperar a la red.
const CACHE = "kampe-juego-3";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== self.location.origin) return;
  if (r.mode === "navigate") {
    e.respondWith(
      // no-cache: siempre se pregunta al servidor (si no, el navegador podía dar la página de hace 10 min
      // y el móvil seguía con la versión anterior tras publicar).
      fetch(r.url, { cache: "no-cache", credentials: "same-origin" })
        .then((res) => { const copia = res.clone(); caches.open(CACHE).then((c) => c.put(r, copia)).catch(() => {}); return res; })
        .catch(() => caches.match(r, { ignoreSearch: true })),
    );
    return;
  }
  e.respondWith(
    caches.open(CACHE).then(async (c) => {
      const guardado = await c.match(r);
      // Guardar nunca estropea la respuesta: si el móvil no deja guardar (sin espacio, respuesta parcial…),
      // el archivo llega igual.
      const red = fetch(r)
        .then((res) => { if (res.ok && res.status === 200) c.put(r, res.clone()).catch(() => {}); return res; })
        .catch(() => guardado || Response.error());
      return guardado || red;
    }),
  );
});
