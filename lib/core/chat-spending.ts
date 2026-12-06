/** A saved user preference, not an entitlement or authorization to spend. */
export type ChatSpendingPreference="capped"|"account_budget";
export function normalizeChatSpendingPreference(value:unknown):ChatSpendingPreference|undefined{
 return value==="capped"||value==="account_budget"?value:undefined;
}
export function accountBudgetChoiceConfirmed(requested:unknown,saved:unknown){
 return normalizeChatSpendingPreference(requested)==="account_budget"&&normalizeChatSpendingPreference(saved)==="account_budget";
}
