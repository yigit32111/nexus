// Run after next build. Never print matched values or source lines.
import {readFileSync,readdirSync} from "node:fs";
import {join} from "node:path";
// Public Paddle.js configuration only. Never expose the API key or webhook secret.
const allowed=new Set(["NEXT_PUBLIC_APP_URL","NEXT_PUBLIC_SUPABASE_URL","NEXT_PUBLIC_SUPABASE_ANON_KEY","NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
 "NEXT_PUBLIC_PADDLE_ENVIRONMENT","NEXT_PUBLIC_PADDLE_CLIENT_TOKEN","NEXT_PUBLIC_PADDLE_PRICE_ID"]);
function files(dir,pattern){
 return readdirSync(dir,{recursive:true}).filter(name=>pattern.test(name)).map(name=>join(dir,name));
}
const source=["next.config.ts","proxy.ts",...["app","components","lib","utils","types"].flatMap(dir=>files(dir,/\.[jt]sx?$/))];
for(const file of source){
 for(const [name] of readFileSync(file,"utf8").matchAll(/\bNEXT_PUBLIC_[A-Z0-9_]+/g)){
  if(!allowed.has(name))throw Error("Unreviewed public configuration in "+file);
 }
}
const chunks=files(".next/static",/\.(?:m?js|map|css)$/);
if(!chunks.length)throw Error("Missing client build");
const secrets=Object.entries(process.env).filter(([name,value])=>!name.startsWith("NEXT_PUBLIC_")&&
 /(?:_API_KEY|_SERVICE_ROLE_KEY|_SECRET|_PRIVATE_KEY|_REDIS_URL|_BYOK_KEYRING)$/.test(name)&&value.length>=20).map(([,value])=>value);
for(const file of chunks){
 const code=readFileSync(file,"utf8");
 if(/-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----|\b(?:sk-|sb_secret_|ghp_)[a-zA-Z0-9_-]{32,}/.test(code)||
   secrets.some(value=>code.includes(value)))throw Error("Potential private credential in "+file);
}
console.log("OK browser configuration and credential checks",source.length,"source files",chunks.length,"static assets");
