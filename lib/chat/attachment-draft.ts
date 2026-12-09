type Target={account:string;chat:string;epoch:number};
type Turn={role:string;attachments?:readonly unknown[]};
/** Never restore raw attachments into a different account, chat or navigation epoch. */
export function canRestoreAttachmentDraft(sent:Target,current:Target,verifiedAccount:string,deleted:boolean):boolean{
 return !deleted&&Boolean(sent.account&&sent.chat)&&sent.account===verifiedAccount&&sent.account===current.account&&sent.chat===current.chat&&sent.epoch===current.epoch;
}
/** Chat history retains attachment metadata, not uploaded file contents. */
export function needsAttachmentReupload(regenerate:readonly Turn[]|undefined,edited:Turn|undefined,attachmentCount:number):boolean{
 const original=edited??regenerate?.findLast(m=>m.role==="user");
 return !!original?.attachments?.length&&attachmentCount===0;
}
