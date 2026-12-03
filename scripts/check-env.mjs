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
 const privilegedFeatures=["NEXUS_DURABLE_MEMORY_ENABLED","NEXUS_DURABLE_KNOWLEDGE_ENABLED","NEXUS_IMAGE_STORAGE_ENABLED","NEXUS_IMAGE_STORAGE_WRITE_ENABLED","NEXUS_IMAGE_STORAGE_DELETE_ENABLED"]
  .filter(name=>env[name]==="true");
 if(privilegedFeatures.length&&!(env.SUPABASE_SECRET_KEY||env.SUPABASE_SERVICE_ROLE_KEY)?.trim()){
  issues.push(`${privilegedFeatures.join(", ")} require a server-only SUPABASE_SECRET_KEY or SUPABASE_SERVICE_ROLE_KEY`);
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
