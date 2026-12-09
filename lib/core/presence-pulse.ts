/** One presence attempt per interval and no overlapping network calls. */
export const PRESENCE_INTERVAL_MS=60_000;
type PulseOptions={
 visible:()=>boolean;
 now:()=>number;
 hasSession:()=>Promise<boolean>;
 touch:()=>Promise<boolean>;
 onSuccess:()=>void;
};
export function createPresencePulse(options:PulseOptions){
 let active=true,inFlight=false,lastAttempt=Number.NEGATIVE_INFINITY;
 async function pulse(){
  if(!active||inFlight||!options.visible())return;
  const now=options.now();
  if(!Number.isFinite(now)||now-lastAttempt<PRESENCE_INTERVAL_MS)return;
  inFlight=true;lastAttempt=now;
  try{
   if(!await options.hasSession()||!active||!options.visible())return;
   const success=await options.touch();
   if(success&&active&&options.visible())options.onSuccess();
  }catch{
   // Presence is best effort; do not reject or retry the call automatically.
  }finally{inFlight=false;}
 }
 return {pulse,stop:()=>{active=false;}};
}
