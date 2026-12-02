/** Local overload protection only; database reservation remains the authoritative quota. */
export class FixedWindowRateGate{
 private readonly entries=new Map<string,{count:number;resetAt:number}>();
 private readonly maxRequests:number;
 private readonly windowMs:number;
 private readonly maxAccounts:number;
 constructor(maxRequests=35,windowMs=60000,maxAccounts=10000){this.maxRequests=maxRequests;this.windowMs=windowMs;this.maxAccounts=maxAccounts;}
 allow(account:string,now=Date.now()):boolean{
  if(!account)return false;
  const entry=this.entries.get(account);
  if(entry&&entry.resetAt>now){
   if(entry.count>=this.maxRequests)return false;
   entry.count++;
   return true;
  }
  if(entry)this.entries.delete(account);
  if(this.entries.size>=this.maxAccounts){
   for(const [key,value] of this.entries)if(value.resetAt<=now)this.entries.delete(key);
   // Never evict a live limit to admit a new account.
   if(this.entries.size>=this.maxAccounts)return false;
  }
  this.entries.set(account,{count:1,resetAt:now+this.windowMs});
  return true;
 }
}
