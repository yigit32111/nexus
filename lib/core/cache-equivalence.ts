/** Conservative semantic equivalence for isolated, timeless definition requests.
 * No external embeddings or fuzzy reuse of arbitrary answers. */
const norm=(s:string)=>s.toLocaleLowerCase("tr-TR").normalize("NFC").trim().replace(/[?.!]+$/u,"").replace(/\s+/g," ");
const unsafe=/\b(?:bugun\w*|dun\w*|yarin\w*|guncel\w*|simdi|su an\w*|bu hafta|bu ay|bu yil|son|yeni\w*|fiyat\w*|kur\w*|doviz\w*|stok\w*|haber\w*|surum\w*|benim|bizim|adim|yasim|adresim|sifrem|hesabim|kendi|degil|olmayan|en|nasil|neden|fark|ornek|detayli|kisa|uzun|kac|hangi)\b/u;
export function definitionIntent(query:string):string|null{
 if(query.length>180||/[\n\r@:/\\\d]/u.test(query))return null;
 const q=norm(query);
 const m=q.match(/^([\p{L}]+(?: [\p{L}]+){0,4}) (?:nedir|ne demek|ne anlama gelir)$/u);
 if(!m||unsafe.test(m[1].normalize("NFKD").replace(/\p{M}/gu,"").replaceAll("ı","i")))return null;
 return "definition-tr-v1:"+ m[1];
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
