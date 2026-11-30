/** Conservative semantic equivalence for isolated, timeless definition requests.
 * No external embeddings or fuzzy reuse of arbitrary answers. */
const norm=(s:string)=>s.toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"").trim().replace(/[?.!]+$/u,"").replace(/\s+/g," ");
const aliases:Record<string,string>={"yapay zeka":"yapay zeka","artificial intelligence":"artificial intelligence"};
const unsafe=/\b(?:bugun|dun|yarin|guncel\w*|son|fiyat\w*|kur|benim|bizim|adim|yasim|adresim|sifrem|hesabim|kendi|degil|olmayan|en|nasil|neden|fark|ornek|detayli|kisa|uzun|kac|hangi)\b/u;
export function definitionIntent(query:string):string|null{
 if(query.length>180||/[\n\r@:/\\\d]/u.test(query))return null;
 const q=norm(query);
 const m=q.match(/^([\p{L}]+(?: [\p{L}]+){0,4}) (?:nedir|ne demek|ne anlama gelir)$/u);
 if(!m||unsafe.test(m[1]))return null;
 return "definition-tr-v1:"+ (aliases[m[1]]??m[1]);
}
export function equivalentPayload(serialized:string,query:string):string{
 const intent=definitionIntent(query);
 if(!intent)return serialized;
 try{
  const turns=JSON.parse(serialized);
  if(!Array.isArray(turns)||turns.filter(t=>t?.role==="user").length!==1)return serialized;
  const last=turns.at(-1);
  if(last?.role!=="user"||last.content!==query)return serialized;
  last.content=intent;
  return JSON.stringify(turns);
 }catch{return serialized;}
}
