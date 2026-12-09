import {spokenReply} from "./speech.ts";

/** Speak only conservative plain-text sentence boundaries before the response is final.
 * Structured Markdown, URLs and uncertain punctuation wait for final sanitization.
 */
export function voiceSegments(text:string,offset:number,finished=false){
 const remainder=text.slice(offset);
 if(finished){
  const clean=spokenReply(remainder);
  return {offset:text.length,segments:clean?[clean]:[]};
 }
 const segments:string[]=[];
 let consumed=0;
 // Limit speculative reading, not final text or ordinary chat output.
 const window=remainder.slice(0,1200);
 for(const match of window.matchAll(/[.!?…](?=\s)/gu)){
  const end=match.index!+match[0].length;
  const candidate=window.slice(consumed,end).trim();
  if(!candidate)continue;
  if(/[\x60\[\]<>*_~#\\]|https?:\/\/|www\./i.test(candidate))break;
  if(candidate.length<24)continue;
  if(match[0]==="."&&/(?:^|\s)[\p{L}]{1,3}\.$/u.test(candidate))continue;
  const clean=spokenReply(candidate);
  if(clean)segments.push(clean);
  consumed=end;
 }
 return {offset:offset+consumed,segments};
}

type Speak=(text:string,onEnd:()=>void,onError:()=>void)=>boolean;
/** Per-turn queue. Never reopen recognition until network completion AND audio drain. */
export function createVoiceSpeechQueue({speak,onStart,onDrained,onError,onWaiting,onPlaying}:{speak:Speak;onStart:()=>void;onDrained:()=>void;onError:()=>void;onWaiting?:()=>void;onPlaying?:()=>void}){
 let offset=0,finished=false,canceled=false,failed=false,playing=false,serial=0,drained=false,started=false;
 const queue:string[]=[];
 function fail(){
  if(canceled||failed||drained)return;
  failed=true;playing=false;queue.length=0;serial++;onError();
 }
 function pump(){
  if(canceled||failed||playing||drained)return;
  const next=queue.shift();
  if(!next){
   if(finished){drained=true;onDrained();}
   else if(started)onWaiting?.();
   return;
  }
  playing=true;
  const id=++serial;
  const end=()=>{if(canceled||failed||!playing||id!==serial)return;playing=false;pump();};
  const error=()=>{if(id===serial&&playing)fail();};
  try{
   if(!started){started=true;onStart();}
   onPlaying?.();
   if(!speak(next,end,error)&&id===serial&&playing)fail();
  }catch{error();}
 }
 function update(text:string,final:boolean){
  if(canceled||failed||finished||drained)return;
  const result=voiceSegments(text,offset,final);
  offset=result.offset;
  queue.push(...result.segments);
  finished=final;
  pump();
 }
 return {
  push:(text:string)=>update(text,false),
  finish:(text:string)=>update(text,true),
  cancel:()=>{canceled=true;serial++;playing=false;queue.length=0;},
 };
}

/** Conservative watchdog for missing synthesis completion callbacks, not a latency estimate. */
export function voicePlaybackTimeout(text:string,rate:number){
 const speed=Number.isFinite(rate)?Math.max(.7,Math.min(1.4,rate)):1;
 return Math.min(180_000,Math.max(15_000,Math.ceil(10_000+Array.from(text).length*160/speed)));
}
