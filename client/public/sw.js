/* AstraSchool PWA: cache somente da interface estática deste escopo.
   API, OpenRouter, mercado, GitHub, leitor e dados do aluno nunca entram. */
const VERSION = "astraschool-pwa-v3";
const BASE = new URL("./", self.location.href).pathname;
const SHELL = [
  "./",
  "./index.html",
  "./offline.html",
  "./baixar.html",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then(async (cache) => {
        await cache.add("./index.html");
        await Promise.allSettled(SHELL.map((item) => cache.add(item)));
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith("astraschool-pwa-") && key !== VERSION)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Escrita, outra origem (OpenRouter/mercado/GitHub/fontes) e fora do escopo:
  // sempre rede direta, nunca cache.
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(BASE)) return;

  const relativo = url.pathname.slice(BASE.length);
  if (
    relativo.startsWith("api/") ||
    relativo.startsWith("__zeros__/") ||
    url.pathname.includes("/api/")
  ) return;

  if (request.mode === "navigate") {
    const pagina = relativo === "baixar.html" ? "./baixar.html" : "./index.html";
    event.respondWith(
      fetch(request)
        .then((response) => {
          // Só a casca do app e a página de instalação viram cópia offline;
          // uma nunca sobrescreve a outra.
          if (response.ok) {
            const copy = response.clone();
            caches.open(VERSION).then((cache) => cache.put(pagina, copy));
          }
          return response;
        })
        .catch(async () =>
          (await caches.match(pagina, { ignoreSearch: true })) ||
          caches.match("./offline.html")
        )
    );
    return;
  }

  const staticAsset = ["script", "style", "image", "font"].includes(request.destination) ||
    /\.(?:js|css|png|jpg|jpeg|svg|webp|woff2?|wasm)$/i.test(url.pathname);
  if (!staticAsset) return;

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response.ok && response.type === "basic") {
            const copy = response.clone();
            caches.open(VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch((error) => {
          if (cached) return cached;
          throw error;
        });
      return cached || network;
    })
  );
});
