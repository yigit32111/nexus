import {CHAT_ACCOUNT_HEADER} from "../chat/turn-ownership.ts";
import {messages,PersonalError,type Failure} from "./types.ts";
export const connectionChange="nexus-byok-change";
export function notifyConnections(account:string){
 window.dispatchEvent(new CustomEvent(connectionChange,{detail:account}));
 if(typeof BroadcastChannel!=="undefined"){
  const channel=new BroadcastChannel(connectionChange);
  channel.postMessage(account);channel.close();
 }
}
export async function personalApi<T>(account:string,path:string,method="GET",body?:object,signal?:AbortSignal):Promise<T>{
 const res=await fetch("/api/byok/"+path,{method,cache:"no-store",redirect:"error",
  headers:{[CHAT_ACCOUNT_HEADER]:account,"Content-Type":"application/json"},
  signal:AbortSignal.any([AbortSignal.timeout(35000),...(signal?[signal]:[])]),
  body:body?JSON.stringify(body):undefined});
 const data=await res.json().catch(()=>null);
 if(!res.ok)throw new PersonalError(Object.hasOwn(messages,data?.code)?data.code as Failure:"UNVERIFIED");
 if(data?.accountId!==account)throw new PersonalError("ACCOUNT_MISMATCH");
 return data as T;
}
