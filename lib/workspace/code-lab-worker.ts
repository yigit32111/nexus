/// <reference lib="webworker" />
import variant from "@jitl/quickjs-singlefile-browser-release-sync";
import { newQuickJSWASMModuleFromVariant } from "quickjs-emscripten-core";
import { CODE_LAB_MAX_OUTPUT, CODE_LAB_MAX_SOURCE, type CodeLabResult } from "./code-lab";

const worker = self as unknown as DedicatedWorkerGlobalScope;

async function execute(source: unknown): Promise<CodeLabResult> {
  if (typeof source !== "string" || source.length > CODE_LAB_MAX_SOURCE) return { ok: false, reason: "limit" };
  const engine = await newQuickJSWASMModuleFromVariant(variant);
  const deadline = performance.now() + 1000;
  let timedOut = false;
  const runtime = engine.newRuntime({
    memoryLimitBytes: 16 * 1024 * 1024,
    maxStackSizeBytes: 256 * 1024,
    interruptHandler: () => { timedOut = performance.now() >= deadline; return timedOut; },
  });

  try {
    const vm = runtime.newContext();
    try {
      let output = "";
      let truncated = false;
      let printed = false;
      function append(text: string) {
        const remaining = CODE_LAB_MAX_OUTPUT - output.length;
        output += text.slice(0, remaining);
        if (text.length > remaining) truncated = true;
      }

      // Expose a text sink only. Avoid inspecting guest objects or invoking their methods.
      const logger = vm.newObject();
      const log = vm.newFunction("log", (...args) => {
        if (printed) append("\n");
        printed = true;
        for (let i = 0; i < args.length && !truncated; i++) {
          if (i) append(" ");
          const value = args[i];
          const kind = vm.typeof(value);
          if (kind === "string" || kind === "number" || kind === "boolean" || kind === "undefined") {
            append(vm.getString(value));
          } else {
            append(vm.eq(value, vm.null) ? "null" : `[${kind}]`);
          }
        }
      });
      try {
        vm.setProp(logger, "log", log);
        vm.setProp(vm.global, "console", logger);
      } finally {
        log.dispose();
        logger.dispose();
      }

      const result = vm.evalCode(source, "code-lab.js", { type: "global" });
      if (result.error) {
        result.error.dispose();
        return { ok: false, reason: timedOut ? "limit" : "javascript" };
      }
      result.value.dispose();
      const jobs = runtime.executePendingJobs(1000);
      if (jobs.error) {
        jobs.error.dispose();
        return { ok: false, reason: timedOut ? "limit" : "javascript" };
      }
      if (timedOut || runtime.hasPendingJob()) return { ok: false, reason: "limit" };
      return { ok: true, text: output, truncated };
    } finally {
      vm.dispose();
    }
  } finally {
    runtime.dispose();
  }
}

worker.addEventListener("message", async (event: MessageEvent<unknown>) => {
  try {
    worker.postMessage(await execute(event.data));
  } catch {
    worker.postMessage({ ok: false, reason: "unavailable" } satisfies CodeLabResult);
  }
}, { once: true });
