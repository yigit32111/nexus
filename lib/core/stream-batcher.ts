/** Coalesce UI updates, not network chunks. First update is immediate; final/abort flush is explicit. */
export function createStreamBatcher(publish:()=>void,delayMs=50,schedule:(fn:()=>void,ms:number)=>unknown=(fn,ms)=>setTimeout(fn,ms),cancelTimer:(id:unknown)=>void=id=>clearTimeout(id as ReturnType<typeof setTimeout>)){
 let timer:unknown,scheduled=false,pending=false,started=false,closed=false;
 function clear(){if(scheduled){cancelTimer(timer);scheduled=false;}}
 function flush(){clear();if(!closed&&pending){pending=false;publish();}}
 return {
  push(){
   if(closed)return;
   pending=true;
   if(!started){started=true;flush();return;}
   if(!scheduled){scheduled=true;timer=schedule(()=>{scheduled=false;flush();},delayMs);}
  },
  flush,
  cancel(){clear();pending=false;closed=true;},
 };
}
