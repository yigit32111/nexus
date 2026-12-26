import type {SupabaseClient} from "@supabase/supabase-js";
import type {Prefs} from "../../types/nexus";
import {hydrateAccountPrefs} from "../core/account-bootstrap.ts";
import {parseMemoryRecords} from "../workspace/memory-snapshot.ts";

type Row={user_id?:string;prefs?:unknown;updated_at?:string|null};
export type PreferenceSnapshot={
  account:string;
  value:Prefs;
  // undefined is a confirmed missing row, null is a legacy row without a date.
  version:string|null|undefined;
  available:boolean;
  preserveCache?:boolean;
};
const fields="user_id,prefs,updated_at";
const dataObject=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==="object"&&!Array.isArray(value);
const equal=(a:unknown,b:unknown)=>a===b||JSON.stringify(a)===JSON.stringify(b);
const consentFields=new Set<keyof Prefs>(["cloudMemory","projectResearch","openaiMemory","historyRecall","autoMemoryExtract","semanticEmbeddings"]);
const memoryFields=new Set<keyof Prefs>([...consentFields,"memoryItems","memoryPins","memoryMode","memoryForgetBefore"]);

export function preferenceSnapshot(account:string,row:Row|null,error:unknown,local?:unknown):PreferenceSnapshot{
  const valid=!!row&&dataObject(row.prefs)&&(!row.user_id||row.user_id===account)&&
    (row.updated_at==null||typeof row.updated_at==="string"&&Number.isFinite(Date.parse(row.updated_at)))&&
    (row.prefs.memoryItems===undefined||parseMemoryRecords(row.prefs.memoryItems)!==null);
  if(!error&&valid){
    return {account,value:hydrateAccountPrefs(row.prefs,null),version:row.updated_at??null,available:true};
  }
  // An absent/deleted row or a failed read is never authorization to replay
  // an old local profile, approval, model, custom prompt or spending decision.
  const cached=hydrateAccountPrefs(null,local);
  const value=hydrateAccountPrefs({theme:cached.theme,appearance:cached.appearance},null);
  const available=!error&&row===null;
  if(available&&cached.chatSpendingPreference==="capped")value.chatSpendingPreference="capped";
  if(!available||cached.memoryItems.length||cached.cloudMemory||cached.openaiMemory)value.memoryMode="off";
  return {account,value,available,version:undefined,preserveCache:!available||cached.memoryItems.length>0};
}

export function recordForgetting(previous:Prefs,next:Prefs,now:number):Prefs{
  if(previous===next)return previous;
  const revoked=previous.memoryItems!==next.memoryItems&&previous.memoryItems.some(old=>
    old.approved&&!next.memoryItems.some(m=>m.id===old.id&&m.approved&&old.text===m.text&&old.category===m.category));
  if(!revoked&&!(next.memoryMode==="off"&&previous.memoryMode!=="off")&&
    !(previous.historyRecall&&!next.historyRecall)&&!(previous.cloudMemory&&!next.cloudMemory))return next;
  return {...next,memoryForgetBefore:Math.max(now,previous.memoryForgetBefore??0)};
}

// Reapply only changes made since this device's last acknowledged revision.
// Never use a union for memory arrays. A missing record may be a deletion.
export function reconcilePreferences(base:Prefs,local:Prefs,remote:Prefs){
  const merged={...remote};
  let conflicted=false;
  const changed=[...memoryFields].some(key=>!equal(base[key],remote[key]));
  for(const key of Object.keys(local) as (keyof Prefs)[]){
    if(equal(local[key],base[key])||equal(local[key],remote[key]))continue;
    if(key==="memoryForgetBefore"){
      merged.memoryForgetBefore=Math.max(local.memoryForgetBefore??0,remote.memoryForgetBefore??0);
      continue;
    }
    const revoking=key==="memoryMode"&&local[key]==="off"||consentFields.has(key)&&local[key]===false;
    if(!revoking&&(changed&&memoryFields.has(key)||!equal(base[key],remote[key]))){
      // Apply a confirmed local deletion only to the same unchanged remote
      // record. A concurrent edit needs a fresh user decision.
      if(key==="memoryItems"){
        const deleted=base.memoryItems.filter(old=>!local.memoryItems.some(m=>m.id===old.id));
        merged.memoryItems=remote.memoryItems.filter(item=>!deleted.some(old=>old.id===item.id&&old.text===item.text&&old.category===item.category&&old.approved===item.approved&&old.createdAt===item.createdAt));
        merged.memoryPins=remote.memoryPins?.filter(id=>merged.memoryItems.some(item=>item.id===id));
      }
      conflicted=true;
      continue;
    }
    Object.assign(merged,{[key]:local[key]});
  }
  return {merged,conflicted};
}

export async function readPreferences(db:SupabaseClient,account:string,signal:AbortSignal){
  const {data,error}=await db.from("nexus_user_settings").select(fields).eq("user_id",account).abortSignal(signal).maybeSingle();
  signal.throwIfAborted();
  return preferenceSnapshot(account,data,error);
}

export async function savePreferences(db:SupabaseClient,base:PreferenceSnapshot,local:Prefs,signal:AbortSignal){
  signal.throwIfAborted();
  if(!base.account||!base.available)throw Error("settings-unverified");
  let expected=base,value=local,conflicted=false;
  for(let attempt=0;attempt<2;attempt++){
    signal.throwIfAborted();
    const prior=expected.version?Date.parse(expected.version):0;
    const updated_at=new Date(Math.max(prior+1,Date.now())).toISOString();
    const table=db.from("nexus_user_settings");
    const row={prefs:value,updated_at};
    const update=expected.version===undefined?null:table.update(row).eq("user_id",base.account);
    const write=update?(expected.version===null?update.is("updated_at",null):update.eq("updated_at",expected.version)):
      table.insert({...row,user_id:base.account});
    const {data,error}=await write.select("user_id,updated_at").abortSignal(signal).maybeSingle();
    signal.throwIfAborted();
    if(!error&&data?.user_id===base.account&&typeof data.updated_at==="string"&&Number.isFinite(Date.parse(data.updated_at))){
      return {snapshot:{...base,value,version:data.updated_at},conflicted};
    }
    if(error&&error.code!=="23505"||data)throw Error("settings-write");
    const latest=await readPreferences(db,base.account,signal);
    if(!latest.available)throw Error("settings-unavailable");
    if(latest.version===undefined){
      // An unconfirmed first insert is not a deletion of a prior revision.
      // Keep this device's pending appearance and never mark a choice saved.
      if(expected.version===undefined)throw Error("settings-unconfirmed");
      return {snapshot:latest,conflicted:true};
    }
    const result=reconcilePreferences(expected.value,value,latest.value);
    conflicted||=result.conflicted;
    if(equal(result.merged,latest.value))return {snapshot:latest,conflicted};
    expected=latest;
    value=result.merged;
  }
  // A third concurrent writer won. Do not fall back to an unconditional save.
  throw Error("settings-conflict");
}
