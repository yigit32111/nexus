/** A saved user preference, not an entitlement or authorization to spend. */
export type ChatSpendingPreference="capped"|"account_budget";
export function normalizeChatSpendingPreference(value:unknown):ChatSpendingPreference|undefined{
 return value==="capped"||value==="account_budget"?value:undefined;
}
export function accountBudgetChoiceConfirmed(requested:unknown,saved:unknown){
 return normalizeChatSpendingPreference(requested)==="account_budget"&&normalizeChatSpendingPreference(saved)==="account_budget";
}

/** Mirror the existing wallet RPC's per-reservation maximum, not a new quota.
 * The atomic wallet and core quota RPCs remain authoritative at dispatch. */
const WALLET_RESERVATION_MAX_MICROUSD=5_000_000;
const validCredit=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
export function subscriptionChatBudget(coreBudget:unknown,wallet:unknown,useExtra=false){
 if(!validCredit(coreBudget)||!wallet||typeof wallet!=="object"||Array.isArray(wallet))return 0;
 const w=wallet as {pro?:unknown;monthly?:unknown;extra?:unknown;spendable?:unknown};
 if(w.pro===false&&w.monthly===0&&useExtra===true&&validCredit(w.extra)){
  return Math.min(coreBudget,w.extra,WALLET_RESERVATION_MAX_MICROUSD);
 }
 if(w.pro!==true||!validCredit(w.monthly)||(useExtra===true&&!validCredit(w.extra)))return 0;
 // A window cannot trigger an early pack debit. Clamp the model's output
 // quote before dispatch, then recheck in SQL under the account lock.
 if(w.spendable!==undefined){
  if(!validCredit(w.spendable)||w.spendable>w.monthly)return 0;
  if(w.spendable<w.monthly)return Math.min(coreBudget,w.spendable,WALLET_RESERVATION_MAX_MICROUSD);
 }
 const available=w.monthly+(useExtra===true?(w.extra as number):0);
 if(!validCredit(available))return 0;
 return Math.min(coreBudget,available,WALLET_RESERVATION_MAX_MICROUSD);
}
/** For paid chat, prose style is not an extra output ceiling. Only an eligible
 * subscription or previously verified explicit account-budget choice qualifies.
 * Never change the user's spending preference, Free, or Live policy. */
export function paidChatUsesModelCapacity(paid:boolean,live:boolean,subscriptionFunded:boolean,accountBudgetApproved:boolean){
 return paid===true&&live!==true&&(subscriptionFunded===true||accountBudgetApproved===true);
}
