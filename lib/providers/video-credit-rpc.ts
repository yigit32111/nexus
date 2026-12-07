import "server-only";
import {createAdminClient} from "../../utils/supabase/admin";
import type {VideoSubmitOps} from "./video-submit-pipeline";
import {createVideoCreditLedgerAdapter} from "./video-credit-ledger-adapter";
/** Service-only RPC wiring. This does not authenticate a user or authorize a quote.
 * Use only from the internal pipeline after a verified account has been established. */
export function videoCreditRpcOps():Pick<VideoSubmitOps,"reserve"|"record"|"unknown">{
 const admin=createAdminClient();
 return createVideoCreditLedgerAdapter(async(name,args)=>{
  const {data,error}=await admin.rpc(name,args).abortSignal(AbortSignal.timeout(4500));
  if(error)throw Error("VIDEO_LEDGER_UNAVAILABLE");
  return data;
 });
}
