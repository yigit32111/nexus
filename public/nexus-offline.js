// A document-only fallback. Do not retain pages, API responses, session
// headers, provider data, or write requests in Cache Storage.
const entryPoints = new Set(["/", "/login", "/welcome", "/workspace"]);

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate" || request.destination !== "document") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !entryPoints.has(url.pathname) || url.search) return;
  event.respondWith(fetch(request).catch(() => new Response(
    `<!doctype html><html lang="tr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#080808"><title>Çevrimdışı · NEXUS</title>
<style>
body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-items:center;background:#080808;color:#fafafa;font:1rem/1.5 system-ui,sans-serif}
main{padding:24px;max-width:26rem}strong{color:#ffd51f;letter-spacing:.14em}h1{line-height:1.15;margin:24px 0 12px;font-size:clamp(1.6rem,7vw,2.2rem)}
p{color:#ccc;margin:0 0 28px}a{display:inline-block;padding:12px 20px;border-radius:12px;color:#101010;background:#ffd51f;font-weight:700;text-decoration:none}
a:focus-visible{outline:3px solid white;outline-offset:4px}
</style></head><body><main><strong>NEXUS</strong><h1>Bağlantı kurulamadı</h1>
<p>Çevrimdışı olabilirsin. Bağlantını kontrol edip yeniden dene.</p>
<a href="">Yeniden dene</a></main></body></html>`,
    {status:503, headers:{
      "Content-Type":"text/html; charset=utf-8",
      "Cache-Control":"private, no-store",
      "Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      "Referrer-Policy":"no-referrer",
      "X-Content-Type-Options":"nosniff"
    }}
  )));
});
