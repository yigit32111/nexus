type ScrollPosition={scrollHeight:number;clientHeight:number;scrollTop:number};
/** Tolerate rounding and small touch scrolls; show only when meaningfully above the latest message. */
export function isAwayFromLatest({scrollHeight,clientHeight,scrollTop}:ScrollPosition,threshold=32):boolean{
 if(![scrollHeight,clientHeight,scrollTop,threshold].every(Number.isFinite)||clientHeight<=0||threshold<0)return false;
 return Math.max(0,scrollHeight-clientHeight-Math.max(0,scrollTop))>threshold;
}
