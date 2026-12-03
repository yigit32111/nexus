export const CODE_LAB_WORKER_URL = "/nexus-code-worker.js";
export const CODE_LAB_MAX_SOURCE = 4000;
export const CODE_LAB_MAX_OUTPUT = 8000;

export type CodeLabResult = { ok: true; text: string; truncated: boolean } |
  { ok: false; reason: "limit" | "javascript" | "unavailable" | "stopped" };

export function runCodeLabJavaScript(source: string, signal: AbortSignal): Promise<CodeLabResult> {
  if (signal.aborted) return Promise.resolve({ ok: false, reason: "stopped" });
  if (source.length > CODE_LAB_MAX_SOURCE) return Promise.resolve({ ok: false, reason: "limit" });

  return new Promise(resolve => {
    let worker: Worker;
    try {
      worker = new Worker(CODE_LAB_WORKER_URL, { type: "module" });
    } catch {
      resolve({ ok: false, reason: "unavailable" });
      return;
    }

    const timeout = setTimeout(() => finish({ ok: false, reason: "limit" }), 5000);
    const stop = () => finish({ ok: false, reason: "stopped" });
    function finish(result: CodeLabResult) {
      clearTimeout(timeout);
      signal.removeEventListener("abort", stop);
      worker.terminate();
      resolve(result);
    }

    signal.addEventListener("abort", stop, { once: true });
    worker.onmessage = (event: MessageEvent<CodeLabResult>) => finish(event.data);
    worker.onmessageerror = () => finish({ ok: false, reason: "unavailable" });
    worker.onerror = () => finish({ ok: false, reason: "unavailable" });
    try {
      worker.postMessage(source);
    } catch {
      finish({ ok: false, reason: "unavailable" });
    }
  });
}
