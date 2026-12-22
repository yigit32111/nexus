import {sanitizeWebSources} from "./web-source.ts";
/**
 * Presentation-only cleanup of numbered web citations. Raw stored model answers
 * and source records remain unchanged. Protect code, math, links and array indices.
 */
// A dollar sign opening another price cannot close inline math.
const protectedParts=/(\x60{3}[\s\S]*?(?:\x60{3}|$)|~~~[\s\S]*?(?:~~~|$)|\x60+[^\x60\n]*\x60+|\$\$[\s\S]*?\$\$|\$[^\n$]+\$(?!\d)|\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]|\[[^\]\n]*\]\([^\n)]*\)|https?:\/\/[^\s<>]+)/g;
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

/** Compare explicit percentages and currency amounts with cited excerpts.
 * Skip ambiguous thousands and bare numbers. This is not semantic verification. */
export function quantityAnchors(text:string){
 const result=new Map<string,string>();
 const expression=/(?<![\p{L}\p{N}.,])([-−]?)(?:(%|USD|EUR|TRY|[$€₺])\s*([-−]?\d{1,12}(?:[.,]\d{1,6})?)(?![.,]\d|\p{N})|(\d{1,12}(?:[.,]\d{1,6})?)\s*(%|USD|EUR|TRY|TL|dolar|euro|lira)(?!\p{L}|\p{N}))/giu;
 const units:Record<string,string>={"%":"percent","$":"usd",usd:"usd",dolar:"usd","€":"eur",eur:"eur",euro:"eur","₺":"try",try:"try",tl:"try",lira:"try"};
 for(const match of text.slice(0,4000).matchAll(expression)){
  const unit=units[(match[2]||match[5]).toLowerCase()];
  const amount=match[3]||match[4];
  const raw=amount.replace(/^[-−]/u,"");
  if(/^[1-9]\d*[.,]\d{3}$/u.test(raw))continue;
  const [whole,decimal=""]=raw.split(/[.,]/u);
  const fraction=decimal.replace(/0+$/u,"");
  const sign=(match[1]||amount!==raw)?"-":"";
  const key=unit+":"+sign+Number(whole)+(fraction?"."+fraction:"");
  if(unit&&!result.has(key))result.set(key,match[0]);
  if(result.size>=16)break;
 }
 return result;
}
/** Keep the review UI and numeric audit on the same sentence and marker boundaries.
 * References are one-based, just like the list shown beside the answer. */
export const CITATION_TEXT_LIMIT=32000;
export function* citedStatements(text:string,sourceCount:number){
 for(const [i,part] of text.slice(0,CITATION_TEXT_LIMIT).split(protectedParts).entries()){
  if(i%2===1)continue;
  let previousEnd=0;
  for(const group of part.matchAll(/(?:\[web[ \t]+[0-9]{1,6}\][ \t]*)+/giu)){
   const at=group.index??0;
   const clause=part.slice(Math.max(previousEnd,at-400),at).trim().replace(/[.!?;]+$/u,"");
   previousEnd=at+group[0].length;
   const statement=clause.split(/[\n;]|[.!?](?=\s)/u).at(-1)?.trim()??"";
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
