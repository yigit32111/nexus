import {readBoundedJson} from "./bounded-json.ts";

/** Optional cache failures are misses. Only accept a single result field. */
export async function readCacheRestResult(response:Response,maxBytes:number,signal:AbortSignal):Promise<unknown>{
 const parsed=await readBoundedJson(response,maxBytes,signal).catch(()=>null);
 if(signal.aborted||!parsed||typeof parsed!=="object"||Array.isArray(parsed))return undefined;
 return Object.keys(parsed).length===1&&"result" in parsed&&Object.hasOwn(parsed,"result")?parsed.result:undefined;
}
