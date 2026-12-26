import {foldIntent} from "./local-intent.ts";

// Only explicit delimiters, a version, or the project marker can extend a
// label beyond its first word. Never derive a namespace from arbitrary prose.
const version=/^((?:[\p{L}][\p{L}\d_-]* ){0,4}[\p{L}][\p{L}\d_-]*)(?::?\s+)(?:(?:version|surum|is|at)\s+)*v?\d+\.\d+(?:\.\d+)?(?:\s+rc\d*)?(?:\s+surumunde)?[.!]?$/u;
const generic=/^(?:ben|biz|my|the|this|bir|projem|yeni|project|proje|our|which|what|that|benim|hangi|bizim|your|current)$/;
const normalize=(text:string)=>foldIntent(text.slice(0,400).trim()).replace(/\s+/g," ").replace(/^(?:proje|project)[: ]+/,"");
export function projectLabel(text:string){
 const line=normalize(text);
 const release=line.match(version)?.[1]?.replace(/(?: (?:version|surum|is|at))+$/,"");
 const name=release??line.match(/^["“]([^"”]{2,80})["”]/u)?.[1]
  ??line.match(/^([\p{L}][\p{L}\d_-]*(?: [\p{L}][\p{L}\d_-]*){0,4}?)(?= (?:projem\w*|projesi\w*|project)\b|\s*[:|])/u)?.[1]
  ??line.match(/^([\p{L}][\p{L}\d_-]{1,39})(?=\s|$)/u)?.[1]??"";
 const label=name.length<=80&&!generic.test(name)?name:"";
 return {label,versionKey:release?label:""};
}
const phrase=(s:string)=>foldIntent(s).match(/[\p{L}\p{N}_-]+/gu)?.join(" ")??"";
// Match complete names. "Atlas Blue" must not also select "Atlas".
export function projectSelection(query:string,labels:readonly string[]){
 const q=foldIntent(query.slice(0,6000)),text=" "+phrase(q)+" ";
 const candidates=[...new Set(labels.filter(Boolean))].filter(name=>text.includes(" "+phrase(name)+" "));
 const before=q.match(/([\p{L}][\p{L}\d_-]{1,39})\s+(?:projem\w*|projesi\w*|project)\b/u)?.[1];
 const after=q.match(/\b(?:project|proje)[: ]+["“]?([\p{L}][\p{L}\d_-]{1,39})/u)?.[1];
 const explicit=!!before&&!generic.test(before)||!!after&&!/^(?:name|status|history|details|adi|bilgileri|durumu|gecmisi)$/.test(after);
 // An explicitly named unknown sibling must never fall back to its parent.
 const target=q.match(/([\p{L}][\p{L}\d_-]{1,39})\s+(?:projem\w*|projesi\w*|icin hosting)\b/u)?.[1];
 const tail=q.match(/\b(?:hosting for|for project|project:)\s+([\p{L}\d_ -]{2,80})[.?!]*$/u)?.[1];
 const matches=new Set(candidates.filter(name=>{
  const key=phrase(name);
  if(target&&!generic.test(target)&&key.split(" ").at(-1)!==target)return false;
  if(tail&&phrase(tail)!==key)return false;
  return !candidates.some(other=>other!==name&&(" "+phrase(other)+" ").includes(" "+key+" "));
 }));
 return {matches,mentioned:candidates.length>0,scoped:explicit||candidates.length>0};
}
