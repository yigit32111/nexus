import type {ModelInfo} from "../../types/nexus";
export type ModelPickerFilter="all"|"free"|"pro"|"vision"|"favorites"|"personal"|"recent";
export const normalizeModelSearch=(value:string)=>value.normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/ı/g,"i").trim();
export function filterModelCatalog(models:readonly ModelInfo[],favoriteIds:readonly string[],filter:ModelPickerFilter,query:string){
 const favorites=new Set(favoriteIds);
 const terms=normalizeModelSearch(query.slice(0,200)).split(/\s+/).filter(Boolean);
 return models.filter(model=>{
  if(filter==="favorites"&&!favorites.has(model.id))return false;
  if(filter==="free"&&!model.free)return false;
  if(filter==="personal"&&!model.personal)return false;
  if(filter==="pro"&&(model.free||model.personal))return false;
  if(filter==="vision"&&!model.vision)return false;
  const text=normalizeModelSearch(model.name+" "+model.id);
  return terms.every(term=>text.includes(term));
 });
}
export function sortModelCatalog(models:readonly ModelInfo[],favoriteIds:readonly string[]){
 const favorites=new Set(favoriteIds);
 return [...models].sort((a,b)=>Number(favorites.has(b.id))-Number(favorites.has(a.id))||Number(Boolean(b.free))-Number(Boolean(a.free))||a.name.localeCompare(b.name,"tr")||a.id.localeCompare(b.id));
}
