// No application cache. A private workspace always comes from the server.
self.addEventListener("install", (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.mode !== "navigate" || request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin ||
      !/^\/(?:interview|join)\/[A-Za-z0-9_-]{32}$/.test(url.pathname)) return;
  event.respondWith(fetch(request).then((response) =>
    response.status >= 500 ? offlinePage() : response
  ).catch(offlinePage));
});

function offlinePage() {
  return new Response(`<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Reconnecting · Talent IQ</title>
<style>
*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at top,#16352f,#101719 65%);min-height:100svh;display:grid;place-items:center;color:#eef9f6;font:16px/1.6 system-ui}
main{width:min(91%,430px);padding:32px;background:#162225;border:1px solid #324844;border-radius:18px}strong{color:#8cf5ba}h1{font-size:26px;margin:16px 0 0}p{color:#bdd1cb}
button{background:#8cf5ba;border:0;border-radius:10px;font:inherit;font-weight:600;padding:11px 16px;color:#112c21;cursor:pointer}
</style></head><body><main>
<strong>Talent IQ</strong><h1>Reconnecting to your room</h1>
<p role="status">Keep this tab open. When the server is back, we’ll verify your seat and restore any saved edits.</p>
<button type="button">Retry now</button></main>
<script>
let busy = false;
async function retry() {
  if (busy) return;
  busy = true;
  try {
    const res = await fetch("/health", { cache: "no-store", signal: AbortSignal.timeout(5000) });
    if (res.ok && (await res.text()).trim() === "ok") return location.reload();
  } catch {}
  busy = false;
}
document.querySelector("button").onclick = retry;
addEventListener("online", retry);
setInterval(retry, 4000);
</script></body></html>`, { headers: {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": "default-src 'none'; connect-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
  } });
}
