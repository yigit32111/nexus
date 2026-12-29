// Render runs a long-lived Node process. Best-effort telemetry must never delay
// generation, create an unbounded retry queue or participate in billing.
let pending = 0;
let dropped = 0;
let failures = 0;
export function metricStatus() {
  return { pending, dropped, failures };
}
export function scheduleMetric(write: () => Promise<void>) {
  if (pending >= 16) {
    dropped++;
    return;
  }
  pending++;
  void (async () => {
    try {
      await write();
    } catch {
      failures++;
    } finally {
      pending--;
    }
  })();
}
