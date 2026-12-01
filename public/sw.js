// 캡처번역 서비스 워커: 앱 껍데기 오프라인 캐시 + 안드로이드 "공유하기" 수신
const SHELL_CACHE = "shell-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith("shell-") && k !== SHELL_CACHE).map((k) => caches.delete(k))),
    ).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // 공유된 이미지 받기 → 캐시에 잠시 저장 → 앱으로 이동
  if (event.request.method === "POST" && url.pathname.endsWith("/share-target")) {
    event.respondWith(
      (async () => {
        const form = await event.request.formData();
        const file = form.get("image");
        if (file instanceof File) {
          const cache = await caches.open("share-target");
          await cache.put("shared-image", new Response(file, { headers: { "Content-Type": file.type } }));
        }
        return Response.redirect(new URL("./?shared=1", self.registration.scope).href, 303);
      })(),
    );
    return;
  }

  // 같은 출처의 GET만: 네트워크 우선, 실패하면 캐시
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(SHELL_CACHE).then((c) => c.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request).then((r) => r || caches.match("./"))),
  );
});
