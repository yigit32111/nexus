import {readBoundedJson} from "./bounded-json.ts";

export async function readCatalogResponse(response:Response,maxBytes=8*1024*1024,signal?:AbortSignal):Promise<{data:unknown[]}>{
 const payload=await readBoundedJson(response,maxBytes,signal).catch(()=>null);
 if(!payload||typeof payload!=="object"||!("data" in payload)||!Array.isArray(payload.data)){
  throw new Error("CORE_CATALOG");
 }
 return payload as {data:unknown[]};
}
