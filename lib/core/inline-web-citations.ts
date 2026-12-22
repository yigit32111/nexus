import {parseQuantities} from "./citation-quantities.ts";
import {sanitizeWebSources} from "./web-source.ts";
/**
 * Presentation-only cleanup of numbered web citations. Raw stored model answers
 * and source records remain unchanged. Protect code, math, links and array indices.
 */
// With a numeric opener, require tight delimiters so a subsequent price
// or formula cannot close the first amount as if it were inline math.
const protectedParts=/(\x60{3}[\s\S]*?(?:\x60{3}|$)|~~~[\s\S]*?(?:~~~|$)|\x60+[^\x60\n]*\x60+|\$\$[\s\S]*?\$\$|(?<!\d)\$(?:(?![ \t]*[-−]?\d)[^\n$]+|(?=\S)[^\n$]+(?<!\s))\$(?![\p{L}\p{N}])|\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]|\[[^\]\n]*\]\([^\n)]*\)|https?:\/\/[^\s<>]+)/gu;
export function withoutInlineWebCitations(text:string,sourceCount:number):string{
 if(!Number.isSafeInteger(sourceCount)||sourceCount<1||sourceCount>6)return text;

 return text.split(protectedParts).map((part,i)=>{
  if(i%2===1)return part;
  return part.replace(/([ \t]+)((?:\[[1-9]\d?(?:[ \t]*,[ \t]*[1-9]\d?)*\][ \t]*)+)(?=[.,;:!?…\n]|$|[A-ZÇĞİÖŞÜ])/gu,(match,_space:string,group:string)=>{
   const ids=group.match(/\d+/g)??[];
   if(!ids.length||ids.some(id=>Number(id)>sourceCount))return match;
   return /[ \t]$/.test(group)?" ":"";
  });
 }).join("");
}

/** Explicit web markers are independent of ordinary numbers and code.
 * Only the sanitized, ordered source list from the same answer can resolve
 * a citation. Existence of a referenced source does not prove entailment. */
export function resolveWebCitations(text:string,sources:unknown,language:"tr"|"en"="tr"){
 const rows=sanitizeWebSources(sources);
 if(!rows.length)return text;
 return text.split(protectedParts).map((part,i)=>{
  if(i%2===1)return part;
  return part.replace(/\[web[ \t]+([0-9]{1,6})\]/giu,(_match,id:string)=>{
   const row=rows[Number(id)-1];
   if(!row||String(Number(id))!==id)return language==="en"?"(unresolved source)":"(kaynak eşleşmedi)";
   // Escape delimiters for the existing Markdown link renderer; preserve the
   // actual retrieved destination and never accept a model-generated URL.
   const url=row.url.replace(/[()]/g,m=>m==="("?"%28":"%29");
   return (language==="en"?"[Source ":"[Kaynak ")+id+"]("+url+")";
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

// Keep text on both sides of an inline link, formula or literal in the
// same statement. An omission cannot join two digits or introduce a marker.
function proseOnly(text:string) {
 return text.replace(protectedParts,token=>token.includes("\n")?"\n":"…");
}
export function quantityAnchors(text:string){
 return parseQuantities(proseOnly(text.slice(0,4000)));
}

function finalClause(text:string) {
 let start=0;
 for(const match of text.matchAll(/[\n;]|[.!?](?=\s)/gu)){
  const at=match.index;
  // Preserve periods in "Jan. 12, 2025" and "12 Jan. 2025", but not
  // a sentence break after a month name ("... in May. Prices rose.").
  if(match[0]==="."&&/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)$/iu.test(text.slice(0,at))
    &&/^\s+(?:\d{1,2},?\s+)?(?:19|20)\d{2}\b/u.test(text.slice(at+1)))continue;
  start=at+1;
 }
 const last=text.slice(start).trim();
 return /^[…\s]*$/u.test(last)?"":last;
}
/** Keep the review UI and numeric audit on the same sentence and marker boundaries.
 * References are one-based, just like the list shown beside the answer. */
export const CITATION_TEXT_LIMIT=32000;
export function* citedStatements(text:string,sourceCount:number){
  const part=proseOnly(text.slice(0,CITATION_TEXT_LIMIT));
  let previousEnd=0;
  for(const group of part.matchAll(/(?:\[web[ \t]+[0-9]{1,6}\][ \t]*)+/giu)){
   const at=group.index??0;
   const clause=part.slice(Math.max(previousEnd,at-400),at).trim().replace(/[.!?;]+$/u,"");
   previousEnd=at+group[0].length;
   const statement=finalClause(clause);
   const ids=new Set<number>();
   let unresolved=false;
   for(const marker of group[0].matchAll(/\[web[ \t]+([0-9]{1,6})\]/giu)){
    const id=Number(marker[1]);
    if(id>0&&id<=sourceCount&&String(id)===marker[1])ids.add(id);
    else unresolved=true;
   }
   yield {statement,ids:[...ids],unresolved};
  }
}

export function auditCitedQuantities(text:string,sources:unknown){
 const rows=sanitizeWebSources(sources);
 const anchors=rows.map(row=>quantityAnchors(row.excerpt??""));
 const out={checkedClaims:0,unmatchedClaims:0,unmatchedValues:0};
 if(!rows.length)return out;
 for(const {statement,ids} of citedStatements(text,rows.length)){
   const values=quantityAnchors(statement);
   if(!values.size||!ids.length)continue;
   const missing=[...values.keys()].filter(v=>!ids.some(id=>anchors[id-1].has(v))).length;
   out.checkedClaims++;
   if(missing){out.unmatchedClaims++;out.unmatchedValues+=missing;}
   if(out.checkedClaims>=64)break;
 }
 return out;
}
