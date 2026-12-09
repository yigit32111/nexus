import { canRetryFreeModel } from "./chat-profiles.ts";

function discard(response:Response){
  // A tee or stalled upstream can defer cancellation indefinitely.
  // Cancellation must not delay the caller or create an unhandled rejection.
  void response.body?.cancel().catch(()=>{});
}

export async function fetchUntilHeaders(
  open: (signal: AbortSignal) => Promise<Response>,
  overall: AbortSignal,
  timeoutMs = 20_000,
): Promise<Response> {
  if(overall.aborted)throw overall.reason;
  const deadline=new AbortController();
  const signal=AbortSignal.any([overall,deadline.signal]);
  let expired=false;
  let abort=()=>{};
  const stop=new Promise<never>((_,reject)=>{
    abort=()=>reject(signal.reason);
    signal.addEventListener("abort",abort,{once:true});
  });
  const timer=setTimeout(()=>{
    expired=true;
    deadline.abort(new DOMException("Provider timeout","TimeoutError"));
  },timeoutMs);
  try{
    const pending=Promise.resolve().then(()=>{
      if(signal.aborted)throw signal.reason;
      return open(signal);
    }).then(response=>{
      if(signal.aborted){discard(response);throw signal.reason;}
      return response;
    });
    // Race the deadline rather than relying on the transport to honor abort.
    const response=await Promise.race([pending,stop]);
    if(signal.aborted){discard(response);throw signal.reason;}
    // Keep the overall signal connected to the response body; the header
    // deadline itself stops once headers are received.
    return response;
  }catch(error){
    if(overall.aborted)throw overall.reason;
    if(expired)return new Response(null,{status:504});
    throw error;
  }finally{
    clearTimeout(timer);
    signal.removeEventListener("abort",abort);
  }
}

export async function retryCompletion(
  response: Response,
  signal: AbortSignal,
  next: () => Promise<Response | null>,
): Promise<Response> {
  if (signal.aborted || !canRetryFreeModel(response.status)) return response;
  const replacement=await next();
  if(!replacement)return response;
  discard(response);
  if(signal.aborted){discard(replacement);throw signal.reason;}
  return replacement;
}
