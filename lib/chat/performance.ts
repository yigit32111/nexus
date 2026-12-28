import {timingSummary} from "../core/timing-summary.ts";

type Result="success"|"error"|"cancelled";
type Sample={
  responseReadyMs:number|null;
  firstTokenMs:number|null;
  totalMs:number;
  result:Result;
  cacheHit:boolean|null;
};

// One fixed-size ring per server module. The only stored data is durations,
// a terminal outcome and an optional answer cache lookup. No per-user labels.
export function createChatPerformance(){
  const capacity=256;
  const samples:Sample[]=[];
  let cursor=0;
  function snapshot(){
    const errors=samples.filter(s=>s.result==="error").length;
    const cancelled=samples.filter(s=>s.result==="cancelled").length;
    const completed=samples.length-cancelled;
    const lookups=samples.filter(s=>s.cacheHit!==null).length;
    const hits=samples.filter(s=>s.cacheHit===true).length;
    return {
      requests:samples.length,errors,cancelled,errorRate:completed?errors/completed:null,
      lookups,hits,cacheHitRate:lookups?hits/lookups:null,
      responseReadyMs:timingSummary(samples.map(s=>s.responseReadyMs)),
      firstTokenMs:timingSummary(samples.map(s=>s.firstTokenMs)),
      totalMs:timingSummary(samples.map(s=>s.totalMs)),
    };
  }
  function record(sample:Sample){
    samples[cursor]=sample;
    cursor=(cursor+1)%capacity;
    if(!cursor&&process.env.NEXUS_CHAT_PERFORMANCE_LOG==="true"){
      try{console.info("nexus_chat_performance",snapshot());}catch{/* Optional diagnostics. */}
    }
  }
  function start(clock:()=>number=()=>performance.now()){
    const started=clock();
    const elapsed=()=>Math.max(0,clock()-started);
    let responseReadyMs:number|null=null,firstTokenMs:number|null=null;
    let cacheHit:boolean|null=null;
    let finished=false;
    function finish(result:Result){
      if(finished)return;
      finished=true;
      record({responseReadyMs,firstTokenMs,totalMs:elapsed(),result,cacheHit});
    }
    return {
      lookup(hit:boolean){cacheHit=hit;},
      // First successful enqueue, including model metadata. Network TTFB is
      // measured separately using Resource Timing in the browser.
      ready(){responseReadyMs??=elapsed();},
      content(text:string){
        if(firstTokenMs===null&&/[^\s\u200B-\u200D\uFEFF]/u.test(text))firstTokenMs=elapsed();
      },
      finish,
      // JSON and pre-encoded local/cache SSE replies are ready all at once.
      buffered(response:Response,hasReply=true,interrupted=false,cancelled=false){
        responseReadyMs=elapsed();
        if(response.ok&&response.body&&hasReply)firstTokenMs=responseReadyMs;
        finish(response.status===499||cancelled?"cancelled":!response.ok||interrupted?"error":"success");
        return response;
      },
    };
  }
  return {start,snapshot};
}

// Route and admin bundles may initialize this module independently in one process.
const runtime=globalThis as typeof globalThis & {nexusChatStats?:ReturnType<typeof createChatPerformance>};
export const chatPerformance=runtime.nexusChatStats??=createChatPerformance();
