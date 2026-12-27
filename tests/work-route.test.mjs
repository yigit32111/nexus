import test from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
import {resumeRequest,workVersion} from "../lib/workspace/work-recovery.ts";

// Exercise the actual route and stage loop. Replace only request lifecycle,
// authentication, storage and the paid/provider boundary with in-memory fakes.
async function loadRoute(){
 const result=await build({
  stdin:{contents:'export * from "./app/api/work/jobs/route.ts"; export {fixture} from "work-fixture";',resolveDir:process.cwd()},
  bundle:true,write:false,platform:"node",format:"esm",
  plugins:[{name:"work-fixtures",setup(builder){
   builder.onResolve({filter:/^(.*\/billing\/work-access|next\/server|work-fixture|.*\/utils\/supabase\/(admin|server)|\.\.\/\.\.\/chat\/route)$/},()=>({path:"fixture",namespace:"work"}));
   builder.onLoad({filter:/.*/,namespace:"work"},()=>({contents:`
     export const hasWorkAccess=async()=>true;
     export const workRequired=()=>Response.json({code:"subscription_required"},{status:403});

    export const fixture={callbacks:[],prompts:[]};
    export const NextRequest=Request;
    export const after=callback=>fixture.callbacks.push(callback);
    export const createClient=()=>({auth:{getUser:async()=>({data:{user:{id:fixture.uid}}})}});
    export const createAdminClient=()=>fixture.db;
    export async function POST(request){
      fixture.prompts.push((await request.json()).messages[0].content);
      return Response.json({reply:"Final result",model:"fixture"});
    }
   `}));
  }}],
 });
 return import("data:text/javascript;base64,"+Buffer.from(result.outputFiles[0].contents).toString("base64"));
}

test("concurrent resumes and duplicate callbacks dispatch only the unfinished step once",async()=>{
 const {POST,GET,fixture}=await loadRoute();
 const id=crypto.randomUUID();
 const user=fixture.uid=crypto.randomUUID();
 const task={id,topic:"Draft",output:"txt",updatedAt:1,steps:[
  {instruction:"Plan",reply:"First result",model:"fixture"},{instruction:"Finish"},
 ]};
 let row={user_id:user,id,task,status:"paused",mode:"single",expires_at:new Date().toISOString(),dispatch_phase:"ready",dispatch_cursor:1};
 const initial=structuredClone(row);
 let reads=0;
 fixture.db={from(table){
  assert.equal(table,"nexus_work_jobs");
  const filters=[];
  let patch;
  return {
   select(){return this;},abortSignal(){return this;},
   eq(k,v){filters.push(r=>r[k]===v);return this;},
   gt(k,v){filters.push(r=>r[k]>v);return this;},
   update(value){patch=value;return this;},
   async maybeSingle(){
    // The two contenders read the same checkpoint before racing their writes.
    const target=!patch&&++reads<=2?initial:row;
    if(!filters.every(f=>f(target)))return {data:null,error:null};
    if(patch)row={...row,...patch};
    return {data:structuredClone(patch?row:target),error:null};
   },
  };
 }};
 const url="http://localhost/api/work/jobs";
 const send=body=>POST(new Request(url,{method:"POST",headers:{"Content-Type":"application/json","X-Nexus-Account":user},body:JSON.stringify(body)}));
 const requests=[crypto.randomUUID(),crypto.randomUUID()].map(next=>resumeRequest(initial,next,"remaining",false));
 const responses=await Promise.all(requests.map(send));
 assert.deepEqual(responses.map(r=>r.status).sort(),[202,409]);
 const winner=requests.find(r=>r.id===row.id);
 assert.equal((await send(winner)).status,200);
 assert.equal(fixture.callbacks.length,1);
 const same=await GET(new Request(url,{headers:{"X-Nexus-Work-Version":workVersion(row)}}));
 assert.deepEqual(await same.json(),{unchanged:true});
 assert.equal((await GET(new Request(url,{headers:{"X-Nexus-Account":"other"}}))).status,409);
 await Promise.all([fixture.callbacks[0](),fixture.callbacks[0]()]);
 assert.equal(fixture.prompts.length,1);
 assert.match(fixture.prompts[0],/First result/);
 assert.equal(row.status,"completed");
 assert.equal(row.dispatch_cursor,2);
 assert.deepEqual(row.task.steps.map(s=>s.reply),["First result","Final result"]);
 assert.equal((await send(winner)).status,200);
 assert.equal(fixture.callbacks.length,1);
});
