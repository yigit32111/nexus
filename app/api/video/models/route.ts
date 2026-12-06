import {getCoreAdmin} from "../../../../lib/core/permissions";
import {accountJson} from "../../../../lib/core/account-http";
import {readCatalogResponse} from "../../../../lib/core/catalog-response";
import {OPENROUTER_BASE,validProviderBase} from "../../../../lib/core/free-catalog";
import {parseVideoCatalog} from "../../../../lib/providers/video-catalog";
import {createVideoCatalogCache} from "../../../../lib/providers/video-catalog-cache";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const catalogCache=createVideoCatalogCache();
export async function GET(){
 const user=await getCoreAdmin().catch(()=>null);
 if(!user)return accountJson({error:"Yetkisiz erişim."},401);
 const explicitKey=process.env.OPENROUTER_API_KEY?.trim();
 const key=explicitKey||(validProviderBase(process.env.AI_BASE_URL||OPENROUTER_BASE)?process.env.AI_API_KEY?.trim():undefined);
 if(!key)return accountJson({error:"OpenRouter kataloğu yapılandırılmamış."},503);
 try{
  // Metadata only; no prompt, account information, video job or credits sent.
  const models=await catalogCache.get(key,async()=>{
   const response=await fetch(OPENROUTER_BASE+"/videos/models",{method:"GET",headers:{Authorization:"Bearer "+key,Accept:"application/json"},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000)});
   return parseVideoCatalog(await readCatalogResponse(response,2*1024*1024));
  });
  return accountJson({models,generationEnabled:false});
 }catch{return accountJson({error:"Video kataloğu şu anda alınamadı."},502);}
}
