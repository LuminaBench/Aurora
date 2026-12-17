// Only cache the immutable app distribution. Never store document data.
const prefix = "aurora-static-" + self.registration.scope + "-";
const key = prefix + version;
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(key);
      for (let i = 0; i < files.length; i += 16) {
        await cache.addAll(
          files
            .slice(i, i + 16)
            .map(
              (f) =>
                new Request(new URL(f, self.registration.scope), {
                  cache: "reload",
                }),
            ),
        );
      }
    })(),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith(prefix) && k !== key) await caches.delete(k);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method !== "GET" ||
    !url.href.startsWith(self.registration.scope)
  )
    return;
  const f =
    url.pathname.slice(new URL(self.registration.scope).pathname.length) ||
    "index.html";
  if (files.includes(f))
    event.respondWith(
      caches
        .open(key)
        .then(
          async (cache) =>
            (await cache.match(new URL(f, self.registration.scope))) ||
            fetch(event.request),
        ),
    );
});
