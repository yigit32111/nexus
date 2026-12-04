import type {CanvasDoc,CanvasVersion} from "../../types/nexus";
import {MAX_CANVAS_VERSIONS,MAX_CANVAS_VERSION_BYTES} from "./canvas-versions.ts";

const MAX_ENVELOPE_BYTES=2*1024*1024;
const size=(s:string)=>new TextEncoder().encode(s).byteLength;
type DraftStorage=Pick<Storage,"getItem"|"setItem"|"removeItem">;
const key=(account:string)=>/^[a-zA-Z0-9_-]{1,128}$/.test(account)?"nexus_canvas_draft_v1_"+account:null;
const record=(v:unknown):v is Record<string,unknown>=>Boolean(v&&typeof v==="object"&&!Array.isArray(v));
export function validateCanvasDraft(value:unknown):CanvasDoc|null{
 if(!record(value)||typeof value.title!=="string"||value.title.length>512||
    typeof value.language!=="string"||value.language.length>64||typeof value.content!=="string"||size(value.content)>MAX_CANVAS_VERSION_BYTES||
    !Array.isArray(value.versions)||value.versions.length<1||value.versions.length>MAX_CANVAS_VERSIONS||
    typeof value.activeVersionIndex!=="number"||!Number.isSafeInteger(value.activeVersionIndex)||value.activeVersionIndex<0||value.activeVersionIndex>=value.versions.length)return null;
 const ids=new Set<string>(),versions:CanvasVersion[]=[];
 let total=0;
 for(const v of value.versions){
  if(!record(v)||typeof v.id!=="string"||!/^[a-zA-Z0-9_-]{1,128}$/.test(v.id)||ids.has(v.id)||
     v.label!=="v"+(versions.length+1)||typeof v.content!=="string"||typeof v.createdAt!=="number"||!Number.isSafeInteger(v.createdAt)||v.createdAt<0)return null;
  total+=size(v.content);if(total>MAX_CANVAS_VERSION_BYTES)return null;
  ids.add(v.id);versions.push({id:v.id,label:v.label,content:v.content,createdAt:v.createdAt});
 }
 return {title:value.title,language:value.language,content:value.content,versions,activeVersionIndex:value.activeVersionIndex};
}
export function readCanvasDraft(storage:DraftStorage,account:string):CanvasDoc|null{
 const k=key(account);if(!k)return null;
 try{
  const raw=storage.getItem(k);
  if(!raw||raw.length>MAX_ENVELOPE_BYTES||size(raw)>MAX_ENVELOPE_BYTES)return null;
  const envelope:unknown=JSON.parse(raw);
  return record(envelope)&&envelope.account===account&&envelope.version===1?validateCanvasDraft(envelope.doc):null;
 }catch{return null;}
}
export function writeCanvasDraft(storage:DraftStorage,account:string,doc:CanvasDoc|null):boolean{
 const k=key(account);if(!k)return false;
 try{
  if(!doc){storage.removeItem(k);return true;}
  const valid=validateCanvasDraft(doc);if(!valid)return false;
  const raw=JSON.stringify({version:1,account,doc:valid});
  if(size(raw)>MAX_ENVELOPE_BYTES)return false;
  storage.setItem(k,raw);return true;
 }catch{return false;}
}
