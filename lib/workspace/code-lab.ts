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

    let settled=false;
    const timeout = setTimeout(() => finish({ ok: false, reason: "limit" }), 5000);
    const stop = () => finish({ ok: false, reason: "stopped" });
    function finish(result: CodeLabResult) {
      if(settled)return;settled=true;
      clearTimeout(timeout);
      signal.removeEventListener("abort", stop);
      worker.terminate();
      resolve(result);
    }

    signal.addEventListener("abort", stop, { once: true });
    worker.onmessage = (event: MessageEvent<unknown>) => {
      const data=event.data;
      if(!data||typeof data!=="object"){finish({ok:false,reason:"unavailable"});return;}
      const result=data as Partial<{ok:boolean;text:string;truncated:boolean;reason:string}>;
      if(result.ok===true&&typeof result.text==="string"&&typeof result.truncated==="boolean"){
        finish({ok:true,text:result.text.slice(0,CODE_LAB_MAX_OUTPUT),truncated:result.truncated||result.text.length>CODE_LAB_MAX_OUTPUT});return;
      }
      if(result.ok===false&&result.reason==="limit"){finish({ok:false,reason:"limit"});return;}
      if(result.ok===false&&result.reason==="javascript"){finish({ok:false,reason:"javascript"});return;}
      finish({ok:false,reason:"unavailable"});
    };
    worker.onmessageerror = () => finish({ ok: false, reason: "unavailable" });
    worker.onerror = () => finish({ ok: false, reason: "unavailable" });
    if(signal.aborted){stop();return;}
    try {
      worker.postMessage(source);
    } catch {
      finish({ ok: false, reason: "unavailable" });
    }
  });
}
