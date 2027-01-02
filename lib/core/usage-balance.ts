export const trialNotice="5 ücretsiz denemeni kullandın. Sohbete devam etmek için Pro veya Pro Plus abonesi ol.";
export type UsageWindows={
 nextFive?:string; nextWeek?:string;
 five:number; week:number; day:number;
 fiveTokens:number; fiveMax:number; weekMax:number; input:number; output:number;
 paidFive:number|null; paidWeek:number|null; month:number|null; pack:number|null;
};
export type PublicWallet={trialLeft?:number|null;pro:boolean;hasExtra:boolean;pending:boolean;limits:UsageWindows|null;owner:boolean};
export type UsageBalance=PublicWallet&{accountId:string};
const count=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0;
const percent=(n:unknown):n is number=>typeof n==="number"&&Number.isFinite(n)&&n>=0&&n<=100;
function windows(value:unknown):UsageWindows|null{
 if(!value||typeof value!=="object")return null;
 const {nextFive,nextWeek,five,week,day,fiveTokens,fiveMax,weekMax,input,output,paidFive=null,paidWeek=null,month=null,pack=null}=value as UsageWindows;
 if(![five,week,day].every(percent)||![input,output,fiveTokens,fiveMax,weekMax,input+output].every(count)||
   !fiveMax||!weekMax||fiveTokens>input+output||![paidFive,paidWeek,month,pack].every(v=>v===null||percent(v)))return null;
 const validTime=(v:unknown):v is string=>typeof v==="string"&&v.length<=40&&Number.isFinite(Date.parse(v));
 return {...(validTime(nextFive)?{nextFive}:{}),...(validTime(nextWeek)?{nextWeek}:{}),five,week,day,fiveTokens,fiveMax,weekMax,input,output,paidFive,paidWeek,month,pack};
}
// Allowlist the public contract. No money, raw reservations or internal caps.
export function publicWallet(wallet:{pro:boolean;extra:number;pending:number;limits?:unknown}|null,owner=false):PublicWallet|null{
 if(!wallet||typeof wallet.pro!=="boolean"||!count(wallet.extra)||!count(wallet.pending))return null;
 return {pro:wallet.pro,hasExtra:wallet.extra>0,pending:wallet.pending>0,limits:windows(wallet.limits),owner};
}
export function usageBalance(payload:unknown,id:string):UsageBalance|null{
 if(!id||!payload||typeof payload!=="object")return null;
 const {accountId,wallet}=payload as {accountId:string;wallet:PublicWallet};
 if(accountId!==id||!wallet||typeof wallet.pro!=="boolean"||typeof wallet.hasExtra!=="boolean"||
   typeof wallet.pending!=="boolean"||typeof wallet.owner!=="boolean")return null;
 const trial=!wallet.owner&&!wallet.pro&&wallet.trialLeft!==undefined;
 const left=count(wallet.trialLeft)&&wallet.trialLeft<=5?wallet.trialLeft:null;
 return {accountId,...(trial?{trialLeft:left}:{}),pro:wallet.pro,hasExtra:wallet.hasExtra,pending:wallet.pending,limits:trial?null:windows(wallet.limits),owner:wallet.owner};
}
export function canSelectPaidModel(id:string|null|undefined,plan:{accountId:string;plan:string;hasExtraCredits:boolean}|null,balance:UsageBalance|null){
 if(!id||plan?.accountId!==id)return false;
 return plan.plan==="pro"||(plan.plan==="free"&&plan.hasExtraCredits&&balance?.accountId===id&&balance.hasExtra===true);
}
export function percentText(value:number|null|undefined,en=false){
 return percent(value)?(value/100).toLocaleString(en?"en-US":"tr-TR",{style:"percent",maximumFractionDigits:2}):"—";
}
