// Browser-side TTFB includes the connection and transport. Turn control requests
// (accept/cancel) are separate from direct chat responses and provider latency.
export function chatResourceTiming(entry:PerformanceResourceTiming,origin:string){
  if(entry.initiatorType!=="fetch")return;
  const name=entry.name===origin+"/api/chat"?"nexus.chat":
    entry.name===origin+"/api/chat/turns"?"nexus.turn":undefined;
  const {startTime,responseStart,responseEnd}=entry;
  if(!name||![startTime,responseStart,responseEnd].every(Number.isFinite)||
    responseStart<=0||responseStart<startTime||responseEnd<responseStart)return;
  return {name,startTime,responseStart,responseEnd};
}

export function watchChatHttp(){
  if(typeof PerformanceObserver==="undefined")return;
  const names=["nexus.chat.ttfb","nexus.chat.http","nexus.turn.ttfb","nexus.turn.http"];
  const observer=new PerformanceObserver(list=>{
    for(const entry of list.getEntries()){
      const sample=chatResourceTiming(entry as PerformanceResourceTiming,location.origin);
      if(!sample)continue;
      try{
        // Retain only the most recent pair in the local Performance timeline.
        const {name,startTime:start,responseStart,responseEnd}=sample;
        performance.clearMeasures(name+".ttfb");
        performance.clearMeasures(name+".http");
        performance.measure(name+".ttfb",{start,end:responseStart});
        performance.measure(name+".http",{start,end:responseEnd});
      }catch{/* Older browsers may not support numeric User Timing boundaries. */}
    }
  });
  try{observer.observe({entryTypes:["resource"]});}catch{return;}
  return ()=>{
    observer.disconnect();
    for(const name of names)performance.clearMeasures(name);
  };
}
