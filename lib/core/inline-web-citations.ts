import {sanitizeWebSources} from "./web-source.ts";
/**
 * Presentation-only cleanup of numbered web citations. Raw stored model answers
 * and source records remain unchanged. Protect code, math, links and array indices.
 */
const protectedParts=/(\x60{3}[\s\S]*?(?:\x60{3}|$)|~~~[\s\S]*?(?:~~~|$)|\x60+[^\x60\n]*\x60+|\$\$[\s\S]*?\$\$|\$[^\n$]+\$|\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]|\[[^\]\n]*\]\([^\n)]*\)|https?:\/\/[^\s<>]+)/g;
export function withoutInlineWebCitations(text:string,sourceCount:number):string{
 if(!Number.isSafeInteger(sourceCount)||sourceCount<1||sourceCount>6)return text;

 return text.split(protectedParts).map((part,i)=>{
  if(i%2===1)return part;
  return part.replace(/([ \t]+)((?:\[[1-9]\d?(?:[ \t]*,[ \t]*[1-9]\d?)*\][ \t]*)+)(?=[.,;:!?…\n]|$|[A-ZÇĞİÖŞÜ])/gu,(match,space:string,group:string)=>{
   const ids=group.match(/\d+/g)??[];
   if(!ids.length||ids.some(id=>Number(id)>sourceCount))return match;
   return /[ \t]$/.test(group)?" ":"";
  });
 }).join("");
}

/** Explicit web markers are independent of ordinary numbers and code.
 * Only the sanitized, ordered source list from the same answer can resolve
 * a citation. Existence of a referenced source does not prove entailment. */
export function resolveWebCitations(text:string,sources:unknown){
 const rows=sanitizeWebSources(sources);
 if(!rows.length)return text;
 return text.split(protectedParts).map((part,i)=>{
  if(i%2===1)return part;
  return part.replace(/\[web[ \t]+([0-9]{1,6})\]/giu,(_match,id:string)=>{
   const row=rows[Number(id)-1];
   if(!row||String(Number(id))!==id)return "(kaynak eşleşmedi)";
   // Escape delimiters for the existing Markdown link renderer; preserve the
   // actual retrieved destination and never accept a model-generated URL.
   const url=row.url.replace(/[()]/g,m=>m==="("?"%28":"%29");
   return "[Kaynak "+id+"]("+url+")";
  });
 }).join("");
}
export function auditWebCitations(text:string,sources:unknown){
 const rows=sanitizeWebSources(sources),valid=new Set<number>();
 let unresolved=0,markers=0;
 if(!rows.length)return {markers,linkedSources:0,unresolved};
 for(const [i,part] of text.split(protectedParts).entries()){
  if(i%2===1)continue;
  for(const match of part.matchAll(/\[web[ \t]+([0-9]{1,6})\]/giu)){
   const n=Number(match[1]);markers++;
   if(rows[n-1]&&String(n)===match[1])valid.add(n);else unresolved++;
  }
 }
 return {markers,linkedSources:valid.size,unresolved};
}
