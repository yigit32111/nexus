import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { build } from "esbuild";

const bundle = await build({
  entryPoints: ["lib/ai/byok/api.ts"], platform: "node", format: "esm", bundle: true, write: false,
  banner: { js: 'const fetch=()=>{throw Error("unexpected network request")};' },
  plugins: [{name: "policy-fixture", setup(b) {
    b.onResolve({filter: /^(server-only|.*utils\/supabase\/(admin|server))$/}, () => ({path:"db", namespace:"fixture"}));
    b.onLoad({filter: /.*/, namespace:"fixture"}, () => ({contents:`
      export const createAdminClient=()=>globalThis.fixture.db;
      export const createClient=async()=>({auth:{getUser:async()=>({data:{user:globalThis.fixture.user}})}});
    `}));
  }}],
});
const {handleByok}=await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
const owner=randomUUID(),staff=randomUUID(),member=randomUUID();
const origin="https://test.invalid",secret=randomBytes(32).toString("hex");
Object.assign(process.env,{
  NEXT_PUBLIC_APP_URL:origin,NEXUS_ADMIN_USER_ID:owner,NEXUS_ADDITIONAL_ADMIN_USER_IDS:staff,
  NEXUS_BYOK_ENABLED:"true",NEXUS_BYOK_KEY_VERSION:"v1",NEXUS_BYOK_KEYRING:JSON.stringify({v1:secret}),
});
const {providers}=await import("../lib/ai/types.ts");
for(const id of providers) process.env["NEXUS_BYOK_"+id.toUpperCase()+"_ENABLED"]=String(id==="openai");
const initial={enabled:true,accepting:true,disabled:[]};
const update={...initial,expected:initial,disabled:["openai"]};
let calls,policy;
test.beforeEach(()=>{
  calls=[];policy=initial;
  globalThis.fixture={db:{
    from(name){
      if(name==="nexus_byok_audit")return {insert:async()=>({})};
      if(name!=="nexus_byok_flags")throw Error("unexpected table");
      return {select:()=>({single:async()=>({data:policy})})};
    },
    async rpc(name,params){
      calls.push([name,params]);
      if(name==="nexus_byok_summary")return {data:{rows:[]}};
      if(name!=="nexus_admin_set_byok")throw Error("unexpected RPC");
      if(JSON.stringify(params.p_expected)!==JSON.stringify(policy))return {data:false};
      policy={enabled:params.p_enabled,accepting:params.p_accepting,disabled:params.p_disabled};
      return {data:true};
    }
  }};
});
async function run(user,body,expectedStatus,header=user,site=origin,path="admin"){
  globalThis.fixture.user=user?{id:user}:null;
  const request=new Request(origin+"/api/byok/"+path,{method:body?"PUT":"GET",
    headers:{"X-Nexus-Chat-Account":header,Origin:site,"Content-Type":"application/json"},
    body:body?JSON.stringify(body):undefined});
  const res=await handleByok(request,{params:Promise.resolve({path:[path]})});
  assert.equal(res.status,expectedStatus);
  assert.equal(res.headers.get("cache-control"),"private, no-store");
  const data=await res.json();
  assert.ok(!JSON.stringify(data).includes(secret));
  return data;
}
test("only a matching authenticated owner can edit the policy",async()=>{
  await run(null,update,401);
  await run(member,null,403);
  await run(staff,update,403);
  await run(owner,update,409,staff);
  await run(owner,update,403,owner,"https://elsewhere.invalid");
  assert.equal(calls.length,0);
});
test("server permissions and owner intent remain distinct, missing vault fails closed",async()=>{
  const result=await run(owner,null,200);
  assert.deepEqual(result.permitted,["openai"]);
  await run(owner,{...update,p_actor:staff},200);
  assert.equal(calls[1][1].p_actor,owner);
  assert.deepEqual((await run(owner,null,200)).permitted,["openai"]);
  assert.deepEqual((await run(member,null,200,member,origin,"providers")).enabled,[]);
  const ring=process.env.NEXUS_BYOK_KEYRING;
  delete process.env.NEXUS_BYOK_KEYRING;
  try{assert.deepEqual((await run(owner,null,200)).permitted,[]);}
  finally{process.env.NEXUS_BYOK_KEYRING=ring;}
});
test("a stale or malformed save cannot replace a more recent decision",async()=>{
  await run(owner,initial,409);
  await run(owner,{...update,disabled:["openai","openai"]},400);
  await run(owner,{...update,expected:{...initial,disabled:["invalid"]}},400);
  assert.equal(calls.length,0);
  await run(owner,update,200);
  const stale=await run(owner,{...update,disabled:[],enabled:false},409);
  assert.equal(stale.code,"POLICY_CHANGED");
  assert.deepEqual(policy.disabled,["openai"]);
  assert.equal(policy.enabled,true);
  assert.equal(calls.length,2);
});
