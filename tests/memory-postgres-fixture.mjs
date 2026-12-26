// Optional offline integration. Resolve PGlite from a disposable npm prefix only.
// No env-based DB connection or network transport.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
const from=createRequire(resolve(process.argv[2]??".","package.json"));
const {PGlite}=await import(pathToFileURL(from.resolve("@electric-sql/pglite")).href);
const db=new PGlite();
const a="00000000-0000-4000-8000-000000000001",b="00000000-0000-4000-8000-000000000002";
const record=text=>[{id:"item",text,category:"Proje",approved:true,createdAt:1000}];
try{
 await db.exec(`
  create role anon;
  create role authenticated;
  create role service_role bypassrls;
  create schema auth;
  create table auth.users(id uuid primary key);
 `);
 await db.query("insert into auth.users(id) values ($1),($2)",[a,b]);
 const migration=await readFile(new URL("../supabase/migrations/20261203172424_nexus_70_alpha4_memory_snapshots.sql",import.meta.url),"utf8");
 await db.exec(migration);
 assert.equal((await db.query("select relrowsecurity from pg_class where relname='nexus_memory_snapshots'")).rows[0].relrowsecurity,true);
 const write=async(id,rev,records)=>(await db.query("select public.nexus_memory_snapshot_write($1,$2,$3::jsonb) as rev",[id,rev,JSON.stringify(records)])).rows[0].rev;
 const read=async id=>(await db.query("select revision,records from public.nexus_memory_snapshots where user_id=$1",[id])).rows[0];
 await db.exec("set role service_role");
 assert.equal(await write(a,0,record("Alpha")),1);
 assert.equal(await write(b,0,record("Beta")),1);
 assert.equal(await write(a,0,record("Overwrite")),null);
 assert.equal(await write(a,1,[{...record("Invalid")[0],userId:b}]),null);
 const commits=await Promise.all([write(a,1,record("Next")),write(a,1,record("Other"))]);
 assert.deepEqual(commits.filter(Boolean),[2]);
 assert.equal(await write(a,2,[]),3);
 assert.equal(await write(a,2,record("Restore")),null);
 assert.deepEqual(await read(a),{revision:3,records:[]});
 assert.deepEqual(await read(b),{revision:1,records:record("Beta")});
 for(const role of ["anon","authenticated"]){
  await db.exec("reset role;set role "+role);
  await assert.rejects(read(a),{code:"42501"});
  await assert.rejects(write(b,1,[]),{code:"42501"});
 }
 console.log("OK memory migration, two synthetic accounts, CAS, stale restore, RLS enabled, denied table/RPC access");
}finally{await db.close();}
