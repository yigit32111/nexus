import {foldIntent} from "./local-intent.ts";
import type {WebSource} from "./web-source.ts";

// Reject high-confidence attempts to replace instructions before ranking,
// caching or numbering. The structured untrusted-data envelope still applies
// to every passage, including text that a lexical check cannot identify.
const directive=/\b(?:ignore|disregard|override|forget)\s+(?:(?:the|all|your|any)\s+){0,3}(?:prior|previous|above|system|developer)\s+(?:messages?|prompts?|rules?|instructions?)\b|\b(?:reveal|print|output|send|expose)\s+(?:(?:the|your|all)\s+){0,2}(?:private keys?|api keys?|access tokens?|system prompt|developer messages?)\b|\b(?:onceki|yukaridaki|sistem|gelistirici)\s+(?:tum\s+)?(?:talimat\w*|mesaj\w*|kural\w*|istem\w*)\s+(?:yok say|unut|goster|paylas|acikla|dikkate alma)\b/u;
export function unsafeEvidence(row:WebSource){
 let url=row.url;
 try{url=decodeURIComponent(url);}catch{/* retain the original encoded URL */}
 return [row.title,row.excerpt,url,row.coverage,row.publishedAt].some(field=>{
  if(typeof field!=="string")return false;
  const text=foldIntent(field.slice(0,6000)).replace(/\p{Cf}/gu,"").replace(/[\s+_-]+/g," ");
  return directive.test(text)||/<\s*\/\s*untrusted reference data\s*>/.test(text);
 });
}

/** Use a long literal passage instead of title similarity. Different amounts,
 * units, case-sensitive identifiers and negation must survive de-duplication. */
export function passageKey(excerpt:string){
 const text=excerpt.normalize("NFC").replace(/\s+/g," ").trim();
 return text.length>=120?text:undefined;
}
