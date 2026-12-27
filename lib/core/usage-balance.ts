export type UsageBalance={
 accountId:string;
 monthly:number;
 monthlyAllowance:number|null;
 extra:number;
 pending:number;
 total:number;
};
function amount(n:unknown):n is number{
 return typeof n==="number"&&Number.isSafeInteger(n)&&n>=0;
}
export function usageBalance(payload:unknown,id:string):UsageBalance|null{
 if(!id||!payload||typeof payload!=="object")return null;
 const data=payload as Record<string,unknown>;
 if(data.accountId!==id||!data.wallet||typeof data.wallet!=="object")return null;
 const {monthly,monthlyAllowance,extra,pending,pro}=data.wallet as Record<string,unknown>;
 if(typeof pro!=="boolean"||!amount(monthly)||!amount(extra)||!amount(pending)||!amount(monthly+extra))return null;
 if(!pro&&monthly!==0)return null;
 if(monthlyAllowance!=null&&(!amount(monthlyAllowance)||monthlyAllowance<monthly))return null;
 // Available balances already exclude holds. Never subtract pending a second time.
 return {accountId:id,monthly,extra,pending,total:monthly+extra,
  monthlyAllowance:pro?(amount(monthlyAllowance)?monthlyAllowance:null):0};
}
export function canSelectPaidModel(id:string|null|undefined,plan:{accountId:string;plan:string;hasExtraCredits:boolean}|null,balance:UsageBalance|null){
 if(!id||plan?.accountId!==id)return false;
 return plan.plan==="pro"||(plan.plan==="free"&&plan.hasExtraCredits&&balance?.accountId===id&&balance.extra>0);
}
export function creditText(micro:number,language:string){
 const locale=language==="en"?"en-US":"tr-TR";
 return new Intl.NumberFormat(locale,{minimumFractionDigits:2,maximumFractionDigits:6}).format(micro/1_000_000);
}
