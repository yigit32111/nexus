// One bounded read on a hosted service. Repeated one-second /login attempts
// can queue multiple full page renders while a sleeping instance starts.
export async function processHealth(origin, request=fetch) {
  const started = performance.now();
  const response = await request(origin + "/healthz", {
    signal: AbortSignal.timeout(90_000), redirect: "error", cache: "no-store"
  });
  const healthy = response.status === 200 && await response.text() === "ok";
  return { healthy, elapsedMs: Math.round(performance.now() - started), headers: response.headers };
}
