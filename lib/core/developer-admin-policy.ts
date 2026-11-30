/** Narrow capabilities. This does not authorize billing changes or user deletion.
 * All previews are inert and never query a target account.
 */
export const developerGrantDurations=[15,1440] as const;
export type DeveloperGrantMinutes=typeof developerGrantDurations[number];
export function parseDeveloperGrant(raw:unknown):{enabled:boolean;minutes:DeveloperGrantMinutes}|null{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const v=raw as Record<string,unknown>;
 if(Object.keys(v).some(k=>k!=="enabled"&&k!=="minutes")||typeof v.enabled!=="boolean")return null;
 if(v.minutes!==undefined&&(!v.enabled||!developerGrantDurations.includes(v.minutes as DeveloperGrantMinutes)))return null;
 return {enabled:v.enabled,minutes:(v.minutes??15) as DeveloperGrantMinutes};
}
export const administrativePreviewActions=["delete_user","adjust_credit","pause_payments","resume_payments"] as const;
type Action=typeof administrativePreviewActions[number];
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function previewAdministrativeAction(raw:unknown,isAdmin:(id:string)=>boolean){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const v=raw as Record<string,unknown>;
 if(!administrativePreviewActions.includes(v.action as Action))return null;
 if(v.action==="pause_payments"||v.action==="resume_payments"){
  if(Object.keys(v).length!==1)return null;
  return {action:v.action,executionAvailable:false,ownerReviewRequired:true,changesApplied:false,checks:["billing_environment","active_subscriptions","provider_reconciliation"]};
 }
 if(typeof v.userId!=="string"||!uuid.test(v.userId)||isAdmin(v.userId))return null;
 const userId=v.userId.toLowerCase();
 if(v.action==="delete_user"){
  if(Object.keys(v).length!==2)return null;
  return {action:v.action,userId,executionAvailable:false,ownerReviewRequired:true,changesApplied:false,checks:["verify_target","active_subscriptions","retention_and_storage","revoke_sessions"]};
 }
 if(Object.keys(v).length!==3||typeof v.deltaMicrousd!=="number"||!Number.isSafeInteger(v.deltaMicrousd)||v.deltaMicrousd===0||Math.abs(v.deltaMicrousd)>5_000_000)return null;
 return {action:"adjust_credit",userId,deltaMicrousd:v.deltaMicrousd,executionAvailable:false,ownerReviewRequired:true,changesApplied:false,checks:["verify_target","ledger_balance","idempotency","billing_environment"]};
}
