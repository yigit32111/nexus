// Called only by the private embedded PostgreSQL runner. No remote connection
// options, production credentials or deployment operations are provided here.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {legacyMigration,legacyShortMigration} from "../scripts/audit-migrations.mjs";

export async function verifyLegacyPolicies(db,first,second){
 const migration=file=>readFile(new URL("../supabase/migrations/"+file,import.meta.url),"utf8");
 await db.query(`
   create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
   grant usage on schema auth to anon,authenticated;
   create table public.nexus_chats(id text primary key);
   insert into public.nexus_chats values ('existing');
 `);
 const metadata=await migration(legacyShortMigration);
 await db.query(metadata);
 await db.query(metadata);
 assert.deepEqual((await db.query("select * from public.nexus_chats")).rows,[{id:"existing",pinned:false,archived:false}]);
 await db.query(await migration(legacyMigration));
 // This historical file granted public reads. Later policy changes are
 // required. The legacy file is not a stand-alone schema or a replay script.
 assert.equal((await db.query("select has_table_privilege('anon','public.nexus_shares','select') ok")).rows[0].ok,true);
 await db.query(await migration("20261126160102_nexus_share_owner_only_access.sql"));
 for(const table of ["nexus_shares","nexus_usage_logs","nexus_gem_docs"]){
  assert.equal((await db.query("select relrowsecurity from pg_class where oid=$1::regclass",["public."+table])).rows[0].relrowsecurity,true);
 }
 await db.query("set role anon");
 await assert.rejects(db.query("select id from public.nexus_shares"),{code:"42501"});
 await db.query("reset role");
 await db.query("set role authenticated");
 for(const account of [first,second]){
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[account]);
  await db.query("insert into public.nexus_shares(id,user_id,title) values ($1,$2,'synthetic')",[account,account]);
  await db.query("insert into public.nexus_gem_docs(id,user_id,gem_id,file_name,content) values ($1,$2,'fixture','sample','test')",[account,account]);
  await db.query("insert into public.nexus_usage_logs(user_id,model,provider) values ($1,'fixture','synthetic')",[account]);
  for(const table of ["nexus_shares","nexus_usage_logs","nexus_gem_docs"]){
   assert.deepEqual((await db.query("select user_id from public."+table)).rows,[{user_id:account}]);
  }
 }
 assert.equal((await db.query("delete from public.nexus_shares where user_id=$1",[first])).rowCount,0);
 await assert.rejects(db.query("insert into public.nexus_gem_docs(id,user_id,gem_id,file_name,content) values ('foreign',$1,'fixture','sample','test')",[first]),{code:"42501"});
 await db.query("reset role");
 console.log("OK isolated legacy SQL: existing chats retained, owner-only sharing, Gem and usage RLS for two accounts");
}
