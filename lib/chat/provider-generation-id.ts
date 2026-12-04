/** Only accept bounded OpenRouter generation IDs, never a client-supplied URL or arbitrary text. */
export function openRouterGenerationId(value:unknown):string|undefined{
 return typeof value==="string"&&/^gen-[A-Za-z0-9_-]{1,156}$/.test(value)?value:undefined;
}
export type GenerationIdentity={id?:string;conflict:boolean};
export function observeGenerationIdentity(current:GenerationIdentity,value:unknown):GenerationIdentity{
 if(current.conflict)return current;
 const id=openRouterGenerationId(value);
 if(!id)return current;
 if(current.id&&current.id!==id)return {conflict:true};
 return {id,conflict:false};
}
export function generationLogFields(value:unknown,enabled:boolean){
 const id=openRouterGenerationId(value);
 return enabled&&id?{provider_generation_id:id}:{};
}

/** Separate owner-only canary, without broadening the existing global rollout. */
export function generationLoggingAllowed(env:Readonly<Record<string,string|undefined>>,owner:boolean,anonymous:boolean){
 return !anonymous&&(env.NEXUS_PROVIDER_GENERATION_LOG_ENABLED==="true"||
  (owner&&env.NEXUS_PROVIDER_GENERATION_OWNER_CANARY_ENABLED==="true"));
}
