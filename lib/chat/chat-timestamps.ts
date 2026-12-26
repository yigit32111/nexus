/** Date values must survive ISO serialization. Null remote timestamps are legacy epoch rows. */
export function remoteChatTime(value:unknown):number{
 return value===null?0:typeof value==="string"&&value?Date.parse(value):NaN;
}
export function validChatTime(value:number):boolean{
 return Number.isFinite(value)&&Math.abs(value)<=8.64e15;
}
export function localChatTime(value:unknown,fallback:number):number{
 const parsed=typeof value==="number"||typeof value==="string"?Number(value):NaN;
 return parsed!==0&&validChatTime(parsed)?parsed:validChatTime(fallback)?fallback:0;
}

/** Postgres keeps microseconds. Date.parse accounts for the UTC offset but
 * drops the final three digits, so compare those only within a millisecond. */
export function compareChatVersions(a:string,b:string):number{
 const ms=Date.parse(a)-Date.parse(b);
 if(ms!==0)return ms;
 const remainder=(t:string)=>Number((t.match(/\.(\d{1,6})(?:Z|[+-]\d\d:\d\d)$/)?.[1]??"").padEnd(6,"0").slice(3));
 return remainder(a)-remainder(b);
}
