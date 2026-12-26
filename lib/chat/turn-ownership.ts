// An expected account can reject a stale tab. Only the verified server session
// can grant access. Older clients omit this hint entirely.
export const CHAT_ACCOUNT_HEADER="X-Nexus-Chat-Account";
export function matchesChatOwner(account:string,headers:Headers,preferences?:unknown){
  const expected=headers.get(CHAT_ACCOUNT_HEADER);
  if(!account||(expected!==null&&expected!==account))return false;
  if(!preferences||typeof preferences!=="object"||!("cloudMemoryAccountId" in preferences))return true;
  return preferences.cloudMemoryAccountId===account;
}

// A job ID is unique within an account. Never let a second owner replace or
// release the first owner's controller, even when their IDs are identical.
export function createTurnRegistry(){
  const controllers=new Map<string,AbortController>();
  const key=(account:string,id:string)=>JSON.stringify([account,id]);
  return {
    acquire(account:string,id:string){
      const slot=key(account,id);
      if(controllers.has(slot))return;
      const controller=new AbortController();
      controllers.set(slot,controller);
      return {
        controller,
        release(){if(controllers.get(slot)===controller)controllers.delete(slot)},
      };
    },
    stop(account:string,id:string){controllers.get(key(account,id))?.abort()},
  };
}
