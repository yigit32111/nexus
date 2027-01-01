import {DEFAULT_PREFS,EMPTY_USAGE_STATS,type Prefs,type ModelInfo} from "../../types/nexus.ts";
import {normalizeAppearance} from "./appearance.ts";
import {normalizeChatSpendingPreference} from "./chat-spending.ts";
const record=(value:unknown):Record<string,any>|null=>value!==null&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,any>:null;
export type AccountPlan={accountId:string;plan:"free"|"pro";hasExtraCredits:boolean};
export const preferenceStorageKey=(accountId:string)=>`nexus_prefs_v3_${accountId}`;
export function hydrateAccountPrefs(cloud:unknown,local:unknown):Prefs{
 const source=record(cloud)??record(local)??{};
 return {
  ...DEFAULT_PREFS,...source,
  model:typeof source.model==="string"?source.model:DEFAULT_PREFS.model,
  memoryItems:Array.isArray(source.memoryItems)?source.memoryItems.slice(0,100):[],
  gems:Array.isArray(source.gems)?source.gems.slice(0,30):[],
  usageStats:{...EMPTY_USAGE_STATS,...(record(source.usageStats)??{})},
  theme:source.theme==="light"?"light":"dark",
  appearance:normalizeAppearance(source.appearance),
  chatSpendingPreference:normalizeChatSpendingPreference(source.chatSpendingPreference),
 };
}
export function accountPlan(accountId:string,plan:unknown,extra:boolean):AccountPlan|null{
 return accountId&&(plan==="free"||plan==="pro")?{accountId,plan,hasExtraCredits:extra}:null;
}
export function normalizeAccountStatus(value:unknown,id:string){
 const s=record(value)??{};
 const matches=Boolean(id)&&s.accountId===id;
 return {
  provider:typeof s.provider==="string"&&s.provider?s.provider:"AI",
  configured:s.configured===true,
  adminAccountId:matches&&s.isAdmin===true?id:"",
  imageStudioAccountId:matches&&s.imageStudioEnabled===true?id:"",
  imageHistoryAccountId:matches&&s.imageHistoryEnabled===true?id:"",
  canvasCloudAccountId:matches&&s.canvasCloudEnabled===true?id:"",
  imageReservation:matches&&s.imageQuotaDisabled===true?"":matches&&s.imageGenerationReservation===100000?"$0.10":"$0.25",
  plan:matches?accountPlan(id,s.plan,s.wallet?.hasExtra===true):null,
  model:matches&&typeof s.model==="string"?s.model:"",
 };
}
export function normalizeAccountModels(value:unknown,id:string){
 const m=record(value)??{};
 const matches=Boolean(id)&&m.accountId===id;
 // Keep a legacy unscoped catalog visible but never infer entitlements from it.
 const foreign=typeof m.accountId==="string"&&m.accountId!==id;
 return {matches,foreign,plan:matches?accountPlan(id,m.plan,m.hasExtraCredits===true):null,
  models:!foreign&&Array.isArray(m.models)?m.models as ModelInfo[]:[],
  note:foreign?"Hesap durumu doğrulanamadı. Sayfayı yenile.":typeof m.note==="string"?m.note:"",
 };
}
