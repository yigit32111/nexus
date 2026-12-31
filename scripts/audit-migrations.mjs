import {auditVirginia} from "./virginia-history.mjs";
import {readdirSync,readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";

// Existing legacy file must be reconciled against migration history before renaming.
// Do not silently skip future malformed filenames or replay old SQL in production.
export const legacyMigration="supabasemigrations20261126200000_nexus_32_features.sql";
export const legacyShortMigration="20261124_nexus_21_chat_metadata.sql";
export function auditMigrationNames(files){
 const errors=[],warnings=[],versions=new Set();
 for(const file of files.filter(f=>f.endsWith(".sql")).sort()){
  if(file===legacyMigration||file===legacyShortMigration){
   const version=file===legacyMigration?"20261126200000":"20261124000000";
   if(versions.has(version))errors.push("Duplicate migration version: "+version);
   versions.add(version);
   warnings.push("Legacy migration requires history reconciliation: "+file);continue;
  }
  const match=/^(\d{14})_[a-zA-Z0-9_-]+\.sql$/.exec(file);
  if(!match){errors.push("Invalid migration filename: "+file);continue;}
  if(versions.has(match[1]))errors.push("Duplicate migration version: "+match[1]);
  versions.add(match[1]);
 }
 return {errors,warnings};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const active=readdirSync(new URL("../supabase/migrations/",import.meta.url));
 const archived=readdirSync(new URL("../supabase/legacy/",import.meta.url));
 const result=auditMigrationNames([...active,...archived]);
 result.errors.push(...auditVirginia(active,file=>readFileSync(new URL("../supabase/migrations/"+file,import.meta.url),"utf8")));
 for(const file of active){
  if(file.endsWith(".sql")&&(!/^\d{14}_/.test(file)||file<"20261208152755_"))
   result.errors.push("Unexpected pre-baseline migration: "+file);
 }
 for(const w of result.warnings)console.warn(w);
 for(const e of result.errors)console.error(e);
 if(result.errors.length)process.exitCode=1;
 else console.log("Migration names and applied Virginia history verified against the recorded baseline.");
}
