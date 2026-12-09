import {randomUUID} from "node:crypto";
import {isDeepStrictEqual} from "node:util";
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const same=isDeepStrictEqual;
const specs=[
 {name:"memory",path:"/api/memory",header:"X-Nexus-Memory-Account",field:"records",empty:[],fixture:(id,now)=>[{id,text:"NEXUS synthetic acceptance "+id,category:"Proje",approved:true,createdAt:now}]},
 {name:"canvas",path:"/api/canvas/cloud",header:"X-Nexus-Canvas-Account",field:"doc",empty:null,fixture:(id,now)=>({title:"Synthetic acceptance",language:"text",content:id,versions:[{id,label:"v1",content:id,createdAt:now}],activeVersionIndex:0})}
];
/** Sessions are authenticated normally, independently, with expected disposable account IDs.
 * No service role, provider calls, user content logs, automatic retries or account deletion.
 * A preflight failure aborts before any write. Cleanup never overwrites unexpected content.
 */
export async function hostedSnapshotAcceptance({a,b,expectedA,expectedB,expectedCommit,confirmed=false}){
 const results=[];const note=(name,passed)=>results.push({name,passed});
 const report=()=>({passed:results.every(r=>r.passed),commit:/^[a-f0-9]{40}$/.test(expectedCommit??"")?expectedCommit:null,checks:results});
 if(!confirmed||!uuid.test(expectedA??"")||!uuid.test(expectedB??"")||expectedA.toLowerCase()===expectedB.toLowerCase()){note("disposable_account_confirmation",false);return report();}
 const verifyBuild=async()=>{
  if(!/^[a-f0-9]{40}$/.test(expectedCommit??""))return false;
  try{
   const builds=await Promise.all([a,b].map(session=>session.request("/manifest.webmanifest",{method:"GET",headers:{}})));
   return builds.every(x=>x.status===200&&x.buildCommit===expectedCommit);
  }catch{return false;}
 };
 if(!await verifyBuild()){note("expected_deployed_commit",false);return report();}
 note("expected_deployed_commit",true);
 const call=async(session,spec,id,body)=>session.request(spec.path,{method:body===undefined?"GET":"POST",headers:{[spec.header]:id},...(body===undefined?{}:{body})});
 const accounts=await Promise.all([a,b].map(async session=>{try{return await session.request("/api/status",{method:"GET",headers:{}});}catch{return null;}}));
 if(accounts[0]?.status!==200||accounts[1]?.status!==200||accounts[0]?.body?.accountId!==expectedA||accounts[1]?.body?.accountId!==expectedB||accounts.some(x=>x?.body?.isAdmin!==false)){note("distinct_non_admin_sessions",false);return report();}
 note("distinct_non_admin_sessions",true);
 const sessions=[{client:a,id:expectedA},{client:b,id:expectedB}];
 const empty=(spec)=>({revision:0,[spec.field]:spec.empty});
 for(const spec of specs){
  for(const {client,id} of sessions){
   let ok=false;try{const res=await call(client,spec,id);ok=res.status===200&&same(res.body,empty(spec));}catch{}
   if(!ok){note(spec.name+"_initially_absent",false);return report();}
  }
  note(spec.name+"_initially_absent",true);
 }
 const token=randomUUID(),now=Date.now();
 for(const spec of specs){
  const fixture=spec.fixture(token,now),payload={revision:0,[spec.field]:fixture};
  const read=async(client,id,expected)=>{const r=await call(client,spec,id);return r.status===200&&same(r.body,expected);};
  const rejected=async(client,id,body,code)=>{const r=await call(client,spec,id,body);return r.status===409&&r.body?.error===code;};
  try{
   const write=await call(a,spec,expectedA,payload);
   if(write.status!==200||write.body?.revision!==1)throw Error("write");
   note(spec.name+"_write",true);
   note(spec.name+"_read",await read(a,expectedA,{revision:1,[spec.field]:fixture}));
   note(spec.name+"_other_account_empty",await read(b,expectedB,empty(spec)));
   note(spec.name+"_mismatched_read_denied",await rejected(b,expectedA,undefined,"account_changed"));
   note(spec.name+"_mismatched_write_denied",await rejected(b,expectedA,payload,"account_changed"));
   note(spec.name+"_stale_write_denied",await rejected(a,expectedA,payload,"revision_conflict"));
  }catch{note(spec.name+"_operation",false);}
  finally{
   // Read back once even if the write response was lost. Never clear someone else's record.
   for(const {client,id} of sessions){
    let clean=false;
    try{
     const current=await call(client,spec,id);
     if(current.status===200&&same(current.body,empty(spec)))clean=true;
     else if(current.status===200&&same(current.body,{revision:1,[spec.field]:fixture})){
      const cleared=await call(client,spec,id,{revision:1,[spec.field]:spec.empty});
      clean=cleared.status===200&&cleared.body?.revision===2&&await read(client,id,{revision:2,[spec.field]:spec.empty});
      if(clean){
       const denied=await rejected(client,id,payload,"revision_conflict");
       note(spec.name+"_stale_restore_denied_"+(id===expectedA?"a":"b"),denied);
       clean=denied&&await read(client,id,{revision:2,[spec.field]:spec.empty});
      }
     }
    }catch{}
    note(spec.name+"_cleanup_"+(id===expectedA?"a":"b"),clean);
   }
  }
  if(results.some(x=>!x.passed))break;
 }
 note("same_deployed_commit_at_finish",await verifyBuild());
 return report();
}
