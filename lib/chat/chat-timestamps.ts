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
