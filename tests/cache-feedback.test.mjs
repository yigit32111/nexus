import assert from "node:assert/strict";
import test from "node:test";
import {randomUUID} from "node:crypto";
import {build} from "esbuild";

// Use the actual receipt, request guard and route. Only the auth/DB boundary
// and the owner lookup are fixtures. No external network or account access.
const result = await build({
  stdin: {
    resolveDir:process.cwd(),
    contents:'export { POST } from "./app/api/cache/route"; export { receipt } from "./lib/cache/engine";',
  },
  bundle:true, platform:"node", format:"esm", write:false,
  plugins:[{name:"cache-fixtures",setup(b){
    b.onResolve({filter:/^(server-only|.*utils\/supabase\/(admin|server)|.*core\/permissions)$/},
      ()=>({path:"fixture",namespace:"fixture"}));
    b.onLoad({filter:/.*/,namespace:"fixture"},()=>({contents:`
      export const createClient = () => ({auth:{getUser:async()=>({data:{user:globalThis.voteUser}})}});
      export const createAdminClient = () => ({rpc:globalThis.voteRpc});
      export const isCoreOwnerId = () => false;
    `}));
  }}],
});
const {POST,receipt}=await import("data:text/javascript;base64,"+Buffer.from(result.outputFiles[0].contents).toString("base64"));
const site="https://test.invalid";
Object.assign(process.env,{
  NEXT_PUBLIC_APP_URL:site, RENDER_EXTERNAL_URL:site, NEXUS_GLOBAL_CACHE_ENABLED:"true",
  NEXUS_CACHE_FEEDBACK_ENABLED:"true", NEXUS_CACHE_RECEIPT_SECRET:randomUUID(),
});
const user={id:randomUUID()}, id=randomUUID();
const vote={action:"vote",id,version:2,vote:"wrong",signature:receipt(user.id,id,2)};
const submit=(patch={},origin=site)=>POST(new Request(site+"/api/cache",{
  method:"POST",headers:{"content-type":"application/json",origin},
  body:JSON.stringify({...vote,...patch}),
}));
test.beforeEach(()=>{globalThis.voteUser=user;});
test.afterEach(()=>{delete globalThis.voteRpc;delete globalThis.voteUser;});

test("vote receipts are bound to the account, entry and version before storage",async()=>{
  let calls=0;
  globalThis.voteRpc=()=>{calls++;return {data:true};};
  assert.equal((await submit({vote:"other"})).status,400);
  assert.equal((await submit({id:randomUUID()})).status,403);
  assert.equal((await submit({version:3})).status,403);
  assert.equal((await submit({},"https://elsewhere.invalid")).status,403);
  globalThis.voteUser={id:randomUUID()};
  assert.equal((await submit()).status,403);
  globalThis.voteUser=null;
  assert.equal((await submit()).status,401);
  assert.equal(calls,0);
});
test("transient vote errors are private and distinct from closed voting",async()=>{
  const calls=[];
  const responses=[{error:{message:"private database detail"}},{data:true},{data:false}];
  globalThis.voteRpc=(name,args)=>{calls.push([name,args]);return responses.shift();};
  for(const expected of [503,200,409]){
    const response=await submit();
    assert.equal(response.status,expected);
    assert.match(response.headers.get("cache-control"),/no-store/);
    assert.doesNotMatch(await response.text(),/private database detail/);
  }
  assert.equal(calls.length,3);
  for(const call of calls)assert.deepEqual(call,["nexus_cache_vote",{e:id,v:2,u:user.id,choice:"wrong"}]);
});
