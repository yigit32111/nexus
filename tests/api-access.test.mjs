import test from "node:test";
import assert from "node:assert/strict";
import {readdirSync,readFileSync} from "node:fs";
import {apiAccess} from "./api-access-matrix.mjs";
import {allowedBrowserWrite} from "../lib/core/browser-write.ts";

test("every deployed method has a reviewed access class including handler factories",()=>{
 const root=new URL("../app/api/",import.meta.url);
 const paths=readdirSync(root,{recursive:true}).map(path=>path.replaceAll("\\","/")).filter(s=>s.endsWith("/route.ts")).map(s=>s.slice(0,-9));
 assert.deepEqual(paths.sort(),apiAccess.map(([path])=>path).sort());
 for(const [path,methods,role] of apiAccess){
  const text=readFileSync(new URL(path+"/route.ts",root),"utf8");
  const method=[...text.matchAll(/export\s+(?:async\s+)?(?:function|const)\s+(GET|POST|DELETE|PUT|OPTIONS|HEAD|PATCH)\b/g)].map(m=>m[1]);
  for(const group of text.matchAll(/export\s*\{([^}]+)\}/g)){
   method.push(...(group[1].match(/\b(GET|POST|DELETE|PUT|OPTIONS|HEAD|PATCH)\b/g)??[]));
  }
  assert.deepEqual(method.sort(),methods.split(" ").sort(),path);
  assert.ok(role.length>0);
  if(role==="owner"){assert.match(text,/getCoreAdmin/,path);assert.match(text,/isCoreOwnerId/,path);}
  if(role==="admin")assert.match(text,/getCoreAdmin/,path);
 }
});
test("cookie API origin checks reject foreign or opaque browser writes before session work",()=>{
 const env={NEXT_PUBLIC_APP_URL:"https://app.example.org",RENDER_EXTERNAL_URL:"https://app.onrender.com"};
 const check=(path,method,headers)=>allowedBrowserWrite(new Request("https://internal.invalid"+path,{method,headers}),path,env);
 for(const [key,methods] of apiAccess){
  if(["mcp","developer-mcp","billing/webhook"].includes(key))continue;
  for(const method of methods.split(" ").filter(m=>m!=="GET")){
   const path="/api/"+key;
   for(const origin of ["https://other.example.org","null","https://app.example.org.invalid","https://internal.invalid"]){
    assert.equal(check(path,method,{origin}),false,path);
   }
   assert.equal(check(path,method,{"sec-fetch-site":"cross-site"}),false,path);
   assert.equal(check(path,method,{origin:env.NEXT_PUBLIC_APP_URL,"sec-fetch-site":"same-site"}),false,path);
   assert.equal(check(path,method,{origin:env.RENDER_EXTERNAL_URL}),true,path);
   assert.equal(check(path,method,{}),true,path);
  }
 }
});
