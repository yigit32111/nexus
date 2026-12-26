// Local production shell with placeholder keys and no session. Never select
// a host from arbitrary input or follow a redirect to an external service.
import assert from "node:assert/strict";
import {apiAccess} from "./api-access-matrix.mjs";
const base="http://127.0.0.1:3000/api/";
assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL,"https://example.supabase.co");
assert.equal(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,"test-placeholder");
let count=0;
for(const [path,methods,,status] of apiAccess){
 for(const method of methods.split(" ")){
  const url=base+path.replace("[id]","00000000-0000-4000-8000-000000000001");
  const payload=path==="mcp"?{jsonrpc:"2.0",id:1,method:"ping"}:{};
  const request={method,signal:AbortSignal.timeout(8000),redirect:"manual",headers:{"Content-Type":"application/json"},
    ...(method==="POST"?{body:JSON.stringify(payload)}:{})};
  const result=await fetch(url,request);
  const expected=status??(method==="POST"?200:405);
  assert.equal(result.status,expected,method+" "+path+" expected "+expected+" received "+result.status);
  await result.arrayBuffer();
  count++;
 }
}
const origin=await fetch(base+"chat",{method:"POST",headers:{Origin:"https://other.invalid","Content-Type":"application/json"},body:"{}",redirect:"manual"});
assert.equal(origin.status,403);
assert.match(origin.headers.get("cache-control"),/no-store/);
console.log("OK local API authorization",apiAccess.length,"routes",count,"methods and cross-origin rejection");
