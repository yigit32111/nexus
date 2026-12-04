import {createHash} from "node:crypto";
import {distributedResponseCache} from "./distributed-response-cache.ts";
import {sanitizeWebSources,type WebSource} from "./web-source.ts";
import {distributedDefinitionAllowed} from "./distributed-cache-envelope.ts";
type Env=Record<string,string|undefined>;
type Request={query:string;topic:string;fresh:boolean;manual?:boolean;newsWindow?:string};
type Turn={role:string;content:unknown};
/** Deliberately narrower than local evidence caching: no current events,
 * sports, personal queries, prior turns, or dates. */
export function sharedResearchAllowed(request:Request,query:string,turns:readonly Turn[]){
 if(request.topic!=="general"||request.fresh||request.newsWindow||!request.manual||turns.length!==1||turns[0].role!=="user"||turns[0].content!==query||query.length>140||/[\r\n\x00-\x1f]/u.test(query))return false;
 const normalized=query.trim().toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"");
 const match=normalized.match(/^(?:webde|internette) (.+)$/u);
 if(!match)return false;
 const subject=match[1];
 if(!distributedDefinitionAllowed(subject,[{role:"user",content:subject}]))return false;
 // Do not store rewritten or context-expanded queries.
 return request.query===query.trim();
}
export function distributedResearchCache(env:Env,account:string,payload:string,signal:AbortSignal,fetcher:typeof fetch=fetch){
 if(payload.length>4096)return undefined;
 const digest=createHash("sha256").update(payload).digest("hex");
 const transport=distributedResponseCache(env,account,digest,signal,fetcher,"research");
 if(!transport)return undefined;
 return {
  async get():Promise<WebSource[]|undefined>{
   const value=await transport.get();
   if(!value)return undefined;
   try{const rows=sanitizeWebSources(JSON.parse(value));return rows.length?rows:undefined;}catch{return undefined;}
  },
  async put(rows:readonly WebSource[]){
   const valid=sanitizeWebSources(rows);
   if(!valid.length)return false;
   return transport.put(JSON.stringify(valid));
  }
 };
}
