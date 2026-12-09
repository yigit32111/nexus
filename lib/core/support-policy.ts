export const supportCategories={account:"Hesap",billing:"Üyelik ve kredi",model:"Model erişimi",bug:"Hata bildirimi",privacy:"Gizlilik ve veri",other:"Diğer"} as const;
export const supportStatuses={open:"Açık",in_progress:"İnceleniyor",resolved:"Çözüldü"} as const;
export type SupportCategory=keyof typeof supportCategories;
export type SupportStatus=keyof typeof supportStatuses;
export type SupportTicket={id:string;category:SupportCategory;subject:string;body:string;status:SupportStatus;response:string|null;created_at:string;updated_at:string};
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const validText=(x:unknown,min:number,max:number)=>typeof x==="string"&&x.trim().length>=min&&x.trim().length<=max&&!/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/u.test(x);
export function parseSupportCreate(value:unknown){
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const x=value as Record<string,unknown>;
 if(Object.keys(x).length!==4||typeof x.requestId!=="string"||!uuid.test(x.requestId)||typeof x.category!=="string"||!Object.hasOwn(supportCategories,x.category)||!validText(x.subject,3,100)||!validText(x.body,10,2000))return null;
 return {requestId:x.requestId,category:x.category as SupportCategory,subject:(x.subject as string).trim(),body:(x.body as string).trim()};
}
export function parseSupportUpdate(value:unknown){
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const x=value as Record<string,unknown>;
 if(Object.keys(x).length!==3||typeof x.id!=="string"||!uuid.test(x.id))return null;
 if(x.status==="in_progress"&&x.response===null)return {id:x.id,status:x.status,response:null};
 if(x.status==="resolved"&&validText(x.response,3,2000))return {id:x.id,status:x.status,response:(x.response as string).trim()};
 return null;
}
