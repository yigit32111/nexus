import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {auditVirginia,baseline,filename} from "../scripts/virginia-history.mjs";
import {productionUrl,assertProductionTarget} from "../scripts/supabase-targets.mjs";
import {virginiaPreview} from "../scripts/check-operations.mjs";

const directory=new URL("../supabase/migrations/",import.meta.url);
const sql=name=>readFileSync(new URL(name,directory),"utf8");
const files=baseline.map(filename);
test("Virginia baseline has an ordered, unique prefix and matches deployed SQL",()=>{
 assert.ok(files.length>=14);
 assert.equal(new Set(baseline.map(r=>r.version)).size,files.length);
 assert.deepEqual(files,[...files].sort());
 assert.deepEqual(auditVirginia(readdirSync(directory),sql),[]);
 assert.deepEqual(auditVirginia(files,file=>sql(file).replaceAll("\n","\r\n")),[]);
});
test("missing, renamed, modified and backdated migrations never pass the Virginia check",()=>{
 for(const file of files){
  assert.ok(auditVirginia(files.filter(f=>f!==file),sql).length);
  assert.ok(auditVirginia(files.map(f=>f===file?f.slice(0,14)+"_new.sql":f),sql).length);
  const edit=name=>name===file?"select 1;\n"+sql(name):sql(name);
  assert.ok(auditVirginia(files,edit).length);
 }
 assert.ok(auditVirginia([...files,"20261229191033_unexpected.sql"],sql).length);
 assert.deepEqual(auditVirginia([...files,"20990101000000_next.sql"],sql),[]);
});
test("production builds require the exact Virginia origin and never print supplied values",()=>{
 for(const host of [{RENDER_SERVICE_ID:"srv-dc1gufajnfac738oco00"},
    {RENDER_EXTERNAL_HOSTNAME:"nexus-ifn5.onrender.com"},{RENDER_EXTERNAL_URL:"https://nexus-ifn5.onrender.com"}]){
  for(const url of [productionUrl,productionUrl+"/"])
   assert.doesNotThrow(()=>assertProductionTarget({...host,NEXT_PUBLIC_SUPABASE_URL:url}));
  for(const url of [undefined,"https://wjipudmyijqjpfmqztty.supabase.co",productionUrl+".invalid",productionUrl+"/?secret=fixture"])
   assert.throws(()=>assertProductionTarget({...host,NEXT_PUBLIC_SUPABASE_URL:url}),err=>/Virginia/.test(err.message)&&!err.message.includes("fixture"));
 }
 assert.doesNotThrow(()=>assertProductionTarget({NEXT_PUBLIC_SUPABASE_URL:"https://example.supabase.co"}));
});
test("only a successful Supabase check on the requested commit and Virginia is confirmation",()=>{
 const sha="a".repeat(40);
 const check={name:"Supabase Preview",app:{slug:"supabase"},head_sha:sha,status:"completed",conclusion:"success",
  details_url:"https://supabase.com/dashboard/project/dwefcxezgdhbuvuvxjjj/branches"};
 const run=(...rows)=>virginiaPreview({total_count:rows.length,check_runs:rows},sha);
 assert.equal(run(check),"OK");
 assert.equal(run(),"UNKNOWN");
 assert.equal(run({...check,head_sha:"b".repeat(40)}),"UNKNOWN");
 for(const conclusion of ["skipped","failure",null])assert.equal(run({...check,conclusion}),"NOT_PASSED");
 for(const details_url of [
  "https://supabase.com/dashboard/project/wjipudmyijqjpfmqztty",
  check.details_url.replace("supabase.com","supabase.com.invalid"),
  check.details_url.replace("branches","../anotherproject"),
 ])assert.equal(run(check,{...check,details_url}),"PROJECT_MISMATCH");
 assert.equal(run({...check,details_url:null}),"UNKNOWN");
 assert.equal(run({...check,app:{slug:"github-actions"}}),"UNKNOWN");
});

test("disabled Virginia previews are distinct from a passing check, mixed results or another project",()=>{
 const sha="1".repeat(40);
 const disabled={app:{slug:"supabase"},name:"Supabase Preview",head_sha:sha,status:"completed",conclusion:"skipped",
  details_url:"https://supabase.com/dashboard/project/dwefcxezgdhbuvuvxjjj/settings/integrations",
  output:{summary:"Creating a new preview branch per PR is disabled. You can re-enable it in Project Integrations Settings."}};
 const run=(...rows)=>virginiaPreview({total_count:rows.length,check_runs:rows},sha);
 assert.equal(run(disabled),"VIRGINIA_BRANCHING_DISABLED");
 const unlinked={...disabled,output:{summary:"This git branch is not associated with any Supabase Branch. You can open a PR to create a new branch."}};
 assert.equal(run(unlinked),"VIRGINIA_BRANCH_UNLINKED");
 assert.equal(run({...unlinked,details_url:"https://supabase.com/dashboard/project/wjipudmyijqjpfmqztty"}),"PROJECT_MISMATCH");
 assert.equal(run(unlinked,{...unlinked,conclusion:"failure"}),"NOT_PASSED");
 assert.equal(run({...disabled,head_sha:"2".repeat(40)}),"UNKNOWN");
 assert.equal(run(disabled,{...disabled,conclusion:"failure"}),"NOT_PASSED");
 assert.equal(run({...disabled,output:{summary:"Skipped"}}),"NOT_PASSED");
 assert.equal(run({...disabled,details_url:"https://supabase.com/dashboard/project/wjipudmyijqjpfmqztty"}),"PROJECT_MISMATCH");
});
