/** Refresh only a reviewed, open memory panel. No hidden polling or automatic writes. */
export const MEMORY_REFRESH_INTERVAL_MS=30000;
export const MEMORY_REFRESH_MIN_GAP_MS=5000;
export function canRefreshMemory(state:{ready:boolean;visible:boolean;inFlight:boolean;now:number;lastRead:number}){
 return state.ready&&state.visible&&!state.inFlight&&state.now-state.lastRead>=MEMORY_REFRESH_MIN_GAP_MS;
}
/** A cleared snapshot has a positive revision; reject older/absent results after seeing it. */
export function acceptsMemoryRevision(highest:number,incoming:number){
 return Number.isSafeInteger(highest)&&highest>=0&&Number.isSafeInteger(incoming)&&incoming>=highest;
}
