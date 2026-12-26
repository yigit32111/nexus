// Deployment preflight: print missing variable names, never values.
export function inspectCoreEnv(env){
 const issues=[];
 const url=env.NEXT_PUBLIC_SUPABASE_URL;
 try{
  const parsed=new URL(url);
  if(!["https:","http:"].includes(parsed.protocol)||parsed.username||parsed.password||parsed.search||parsed.hash)throw Error();
  if(parsed.protocol==="http:"&&!["localhost","127.0.0.1","[::1]"].includes(parsed.hostname))throw Error();
 }catch{issues.push("NEXT_PUBLIC_SUPABASE_URL must be a valid HTTPS URL (HTTP allowed only for local development)");}
 if(!(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||env.NEXT_PUBLIC_SUPABASE_ANON_KEY)?.trim())issues.push("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY is required");
 const publicKey=env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||env.NEXT_PUBLIC_SUPABASE_ANON_KEY||"";
 if(publicKey.startsWith("sb_secret_")||[env.SUPABASE_SECRET_KEY,env.SUPABASE_SERVICE_ROLE_KEY].some(secret=>secret&&publicKey===secret))issues.push("Supabase privileged credentials must not be exposed as a public key");
 for(const name of Object.keys(env))if(/^NEXT_PUBLIC_.*(?:SECRET|SERVICE_ROLE|PRIVATE_KEY|WEBHOOK_SECRET)/i.test(name)&&env[name])issues.push("Unexpected publicly exposed secret variable: "+name);
 // Validate only known rollout switches; a typo must not silently change launch scope.
 const rolloutFlags=[
  "NEXUS_ADVANCED_RESEARCH","NEXUS_CHAT_PERFORMANCE_LOG","NEXUS_TAVILY_ENABLED",
  "NEXUS_DURABLE_MEMORY_ENABLED","NEXUS_DURABLE_MEMORY_ALL_USERS",
  "NEXUS_DURABLE_KNOWLEDGE_ENABLED","NEXUS_DURABLE_KNOWLEDGE_ALL_USERS",
  "NEXUS_SEMANTIC_EMBEDDINGS","NEXUS_IMAGE_STORAGE_ENABLED",
  "NEXUS_IMAGE_STORAGE_ALL_USERS_READ_ENABLED","NEXUS_IMAGE_STORAGE_WRITE_ENABLED",
  "NEXUS_IMAGE_STORAGE_DELETE_ENABLED","NEXUS_PROVIDER_GENERATION_LOG_ENABLED","NEXUS_PROVIDER_GENERATION_OWNER_CANARY_ENABLED","NEXUS_RECONCILIATION_PREVIEW_ENABLED","NEXUS_CANVAS_CLOUD_ENABLED","NEXUS_CANVAS_CLOUD_ALL_USERS"
 ];
 for(const flag of rolloutFlags){
  const value=env[flag];
  if(value!==undefined&&value!==""&&value!=="true"&&value!=="false")issues.push(flag+" must be true or false");
 }
 for(const name of ["NEXUS_RESEARCH_BUDGET_MICRO_USD","NEXUS_TAVILY_BASIC_MICRO_USD","NEXUS_BRAVE_CONTEXT_MICRO_USD","NEXUS_EMBEDDING_MICRO_USD_PER_MILLION"]){
  const value=env[name];
  if(value===undefined||value==="")continue;
  if(!/^[1-9]\d{0,8}$/.test(value)&&!(name==="NEXUS_RESEARCH_BUDGET_MICRO_USD"&&value==="0"))
   issues.push(name+" must be a positive integer of at most 9 digits (zero allowed for the budget)");
  if(name==="NEXUS_RESEARCH_BUDGET_MICRO_USD"&&env.NEXUS_ADVANCED_RESEARCH!=="true")
   issues.push("NEXUS_RESEARCH_BUDGET_MICRO_USD requires NEXUS_ADVANCED_RESEARCH");
 }
 if(env.NEXUS_DISTRIBUTED_RATE_ENABLED!==undefined&&env.NEXUS_DISTRIBUTED_RATE_ENABLED!==""&&!["true","false"].includes(env.NEXUS_DISTRIBUTED_RATE_ENABLED))issues.push("NEXUS_DISTRIBUTED_RATE_ENABLED must be true or false");
 if(env.NEXT_PUBLIC_UPSTASH_REDIS_REST_TOKEN)issues.push("Unexpected publicly exposed Redis credential: NEXT_PUBLIC_UPSTASH_REDIS_REST_TOKEN");
 if(env.NEXUS_DISTRIBUTED_RATE_ENABLED==="true"){
  const token=env.UPSTASH_REDIS_REST_TOKEN;
  if(!token||token.length>4096||/\s/.test(token))issues.push("NEXUS_DISTRIBUTED_RATE_ENABLED requires server-only UPSTASH_REDIS_REST_TOKEN");
  try{
   const u=new URL(env.UPSTASH_REDIS_REST_URL||"");
   if(u.protocol!=="https:"||! /^[a-z0-9-]+\.upstash\.io$/i.test(u.hostname)||u.username||u.password||u.port||u.search||u.hash||u.pathname!=="/")throw Error();
  }catch{issues.push("NEXUS_DISTRIBUTED_RATE_ENABLED requires a valid Upstash HTTPS REST origin");}
 }
 if(env.NEXUS_DISTRIBUTED_CACHE_ENABLED!==undefined&&env.NEXUS_DISTRIBUTED_CACHE_ENABLED!==""&&!["true","false"].includes(env.NEXUS_DISTRIBUTED_CACHE_ENABLED))issues.push("NEXUS_DISTRIBUTED_CACHE_ENABLED must be true or false");
 for(const key of ["NEXT_PUBLIC_NEXUS_CACHE_REDIS_REST_TOKEN","NEXT_PUBLIC_NEXUS_CACHE_ENCRYPTION_KEY","NEXT_PUBLIC_NEXUS_RENDER_CACHE_REDIS_URL","NEXT_PUBLIC_NEXUS_RENDER_CACHE_ENCRYPTION_KEY"])if(env[key])issues.push("Unexpected publicly exposed cache credential: "+key);
 if(env.NEXUS_DISTRIBUTED_RESEARCH_CACHE_ENABLED!==undefined&&env.NEXUS_DISTRIBUTED_RESEARCH_CACHE_ENABLED!==""&&!["true","false"].includes(env.NEXUS_DISTRIBUTED_RESEARCH_CACHE_ENABLED))issues.push("NEXUS_DISTRIBUTED_RESEARCH_CACHE_ENABLED must be true or false");
 if(env.NEXUS_DISTRIBUTED_HEALTH_ENABLED!==undefined&&env.NEXUS_DISTRIBUTED_HEALTH_ENABLED!==""&&!["true","false"].includes(env.NEXUS_DISTRIBUTED_HEALTH_ENABLED))issues.push("NEXUS_DISTRIBUTED_HEALTH_ENABLED must be true or false");
 if(env.NEXUS_DISTRIBUTED_CACHE_ENABLED==="true"||env.NEXUS_DISTRIBUTED_RESEARCH_CACHE_ENABLED==="true"||env.NEXUS_DISTRIBUTED_HEALTH_ENABLED==="true"){
  if(env.NEXUS_RENDER_CACHE_REDIS_URL){
   if(!/^redis:\/\/red-[a-z0-9]{10,40}:6379\/?$/.test(env.NEXUS_RENDER_CACHE_REDIS_URL))issues.push("NEXUS_RENDER_CACHE_REDIS_URL must be a private Render Key Value URL");
   if(!/^[a-f0-9]{64}$/i.test(env.NEXUS_RENDER_CACHE_ENCRYPTION_KEY||""))issues.push("Render cache requires a server-only 32-byte hex NEXUS_RENDER_CACHE_ENCRYPTION_KEY");
   if((env.NEXUS_DISTRIBUTED_CACHE_ENABLED==="true"||env.NEXUS_DISTRIBUTED_RESEARCH_CACHE_ENABLED==="true")&&!env.NEXUS_ALPHA4_CANARY_ACCOUNT_IDS)issues.push("Render response and research cache require explicit test-account allowlist");
  }else{
  const token=env.NEXUS_CACHE_REDIS_REST_TOKEN;
  if(!token||token.length>4096||/\s/.test(token))issues.push("NEXUS_DISTRIBUTED_CACHE_ENABLED requires server-only NEXUS_CACHE_REDIS_REST_TOKEN");
  if(!/^[a-f0-9]{64}$/i.test(env.NEXUS_CACHE_ENCRYPTION_KEY||""))issues.push("NEXUS_DISTRIBUTED_CACHE_ENABLED requires a 32-byte hex NEXUS_CACHE_ENCRYPTION_KEY");
  try{
   const u=new URL(env.NEXUS_CACHE_REDIS_REST_URL||"");
   if(u.protocol!=="https:"||! /^[a-z0-9-]+\.upstash\.io$/i.test(u.hostname)||u.username||u.password||u.port||u.search||u.hash||u.pathname!=="/")throw Error();
   if(env.UPSTASH_REDIS_REST_URL&&u.origin===new URL(env.UPSTASH_REDIS_REST_URL).origin)issues.push("Distributed cache must use a separate Redis database from the rate gate");
  }catch{issues.push("NEXUS_DISTRIBUTED_CACHE_ENABLED requires a valid dedicated Upstash HTTPS REST origin");}
  }
 }
 const canary=env.NEXUS_ALPHA4_CANARY_ACCOUNT_IDS;
 if(canary){
  const ids=canary.split(",").map(id=>id.trim().toLowerCase());
  const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
  if(canary.length>100||ids.length>2||ids.some(id=>!uuid.test(id))||new Set(ids).size!==ids.length){
   issues.push("NEXUS_ALPHA4_CANARY_ACCOUNT_IDS must contain at most two distinct UUIDs");
  }
 }
 // Keep dependent switches configured while their master is off for safe rollback.
 // Provider credentials must never be published to browser bundles.
 for(const name of ["OPENROUTER_API_KEY","OPENAI_API_KEY","AI_API_KEY","NEXUS_EMBEDDING_KEY","TAVILY_API_KEY","BRAVE_SEARCH_API_KEY","NEXUS_NATIVE_SEARCH_KEY"]){
  if(env["NEXT_PUBLIC_"+name])issues.push("Unexpected publicly exposed provider credential: NEXT_PUBLIC_"+name);
 }
 const privilegedFeatures=["NEXUS_DURABLE_MEMORY_ENABLED","NEXUS_DURABLE_KNOWLEDGE_ENABLED","NEXUS_IMAGE_STORAGE_ENABLED","NEXUS_IMAGE_STORAGE_WRITE_ENABLED","NEXUS_IMAGE_STORAGE_DELETE_ENABLED","NEXUS_CANVAS_CLOUD_ENABLED","NEXUS_PROVIDER_GENERATION_LOG_ENABLED","NEXUS_PROVIDER_GENERATION_OWNER_CANARY_ENABLED","NEXUS_RECONCILIATION_PREVIEW_ENABLED"]
  .filter(name=>env[name]==="true");
 if(privilegedFeatures.length&&!(env.SUPABASE_SECRET_KEY||env.SUPABASE_SERVICE_ROLE_KEY)?.trim()){
  issues.push(`${privilegedFeatures.join(", ")} require a server-only SUPABASE_SECRET_KEY or SUPABASE_SERVICE_ROLE_KEY`);
 }
 if(env.NEXUS_PROVIDER_GENERATION_OWNER_CANARY_ENABLED==="true"){
  if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test((env.NEXUS_ADMIN_USER_ID||"").trim()))issues.push("NEXUS_PROVIDER_GENERATION_OWNER_CANARY_ENABLED requires a valid NEXUS_ADMIN_USER_ID");
 }
 if(env.NEXUS_RECONCILIATION_PREVIEW_ENABLED==="true"){
  if(env.NEXUS_PROVIDER_GENERATION_LOG_ENABLED!=="true")issues.push("NEXUS_RECONCILIATION_PREVIEW_ENABLED requires NEXUS_PROVIDER_GENERATION_LOG_ENABLED=true");
  if(!(env.OPENROUTER_API_KEY||env.AI_API_KEY)?.trim())issues.push("NEXUS_RECONCILIATION_PREVIEW_ENABLED requires server-only OpenRouter credentials");
  if((env.AI_BASE_URL||"https://openrouter.ai/api/v1").replace(/\/+$/,"")!=="https://openrouter.ai/api/v1")issues.push("NEXUS_RECONCILIATION_PREVIEW_ENABLED requires the official OpenRouter base URL");
  if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test((env.NEXUS_ADMIN_USER_ID||"").trim()))issues.push("NEXUS_RECONCILIATION_PREVIEW_ENABLED requires a valid NEXUS_ADMIN_USER_ID");
 }
 if(env.NEXUS_DURABLE_KNOWLEDGE_ENABLED==="true"){
  if(env.NEXUS_SEMANTIC_EMBEDDINGS!=="true")issues.push("NEXUS_DURABLE_KNOWLEDGE_ENABLED requires NEXUS_SEMANTIC_EMBEDDINGS=true");
  if(!env.NEXUS_EMBEDDING_KEY?.trim())issues.push("NEXUS_DURABLE_KNOWLEDGE_ENABLED requires the server-only NEXUS_EMBEDDING_KEY");
 }
 return issues;
}
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const issues=inspectCoreEnv(process.env);
 for(const issue of issues)console.error(issue);
 if(issues.length)process.exitCode=1;
 else console.log("Core environment preflight passed.");
}
