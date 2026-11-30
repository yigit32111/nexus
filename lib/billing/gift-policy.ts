const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type GiftAction={action:"grant";userId:string;days:7|30;amount:500000|1000000|2000000;confirm:true}|{action:"revoke";userId:string;confirm:true};
export function parseGiftAction(value:unknown):GiftAction|null{
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const p=value as Record<string,unknown>;
 if(typeof p.userId!=="string"||!uuid.test(p.userId)||p.confirm!==true)return null;
 const userId=p.userId.toLowerCase();
 if(p.action==="revoke"&&Object.keys(p).length===3)return {action:"revoke",userId,confirm:true};
 if(p.action!=="grant"||Object.keys(p).length!==5||(p.days!==7&&p.days!==30)||(p.amount!==500000&&p.amount!==1000000&&p.amount!==2000000))return null;
 return {action:"grant",userId,days:p.days,amount:p.amount,confirm:true};
}
