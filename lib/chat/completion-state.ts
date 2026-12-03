export type CompletionStatus="complete"|"length"|"interrupted"|"filtered"|"stopped";
export function sanitizeCompletionStatus(value:unknown):CompletionStatus|undefined{
 return value==="complete"||value==="length"||value==="interrupted"||value==="filtered"||value==="stopped"?value:undefined;
}
export function providerCompletionStatus(reason:unknown):CompletionStatus{
 return reason==="stop"?"complete":reason==="length"?"length":reason==="content_filter"?"filtered":"interrupted";
}
export function transportCompletionStatus(status:CompletionStatus|undefined,done:boolean):CompletionStatus{
 return done?(status??"complete"):status==="filtered"?"filtered":"interrupted";
}
export function canContinue(status:unknown,model:unknown,content:unknown):boolean{
 return (status==="length"||status==="interrupted"||status==="stopped")&&typeof model==="string"&&model!=="auto"&&model.length<=180&&/^[a-zA-Z0-9._/-]+(?::[a-zA-Z0-9._-]+)?$/.test(model)&&typeof content==="string"&&Boolean(content.trim());
}
export const CONTINUATION_PROMPT="Kaldığın yerden devam et. Önceki yanıtı tekrar etme; yalnızca eksik kısmı tamamla.";
export function isContinuationPrompt(value:unknown):boolean{return value===CONTINUATION_PROMPT;}
export function boundedHistoryText(role:"user"|"assistant",content:string):string{
 const limit=24000;
 if(content.length<=limit)return content;
 if(role==="user")return content.slice(0,limit);
 const marker="\n[Önceki yanıtın orta kısmı bağlam sınırı nedeniyle çıkarıldı.]\n";
 return content.slice(0,8000)+marker+content.slice(-(limit-8000-marker.length));
}
