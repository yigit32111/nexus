export const HISTORY_REFRESH_INTERVAL_MS=15_000;
export const HISTORY_REFRESH_MIN_GAP_MS=3_000;
/** Per-mounted-account refresh guard. Skipped requests do not consume the cooldown. */
export function createHistoryRefreshGate(){
 let lastStart=Number.NEGATIVE_INFINITY,inFlight=false;
 return {
  begin(now:number,eligible:boolean){
   if(!eligible||inFlight||!Number.isFinite(now)||now-lastStart<HISTORY_REFRESH_MIN_GAP_MS)return false;
   lastStart=now;inFlight=true;return true;
  },
  finish(){inFlight=false;}
 };
}
