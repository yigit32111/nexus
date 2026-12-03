import {isCoreOwnerId} from "../../../lib/core/permissions";
import {createMemoryHandlers} from "../../../lib/workspace/memory-http";
import {createClient} from "../../../utils/supabase/server";
import {createAdminClient} from "../../../utils/supabase/admin";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const {GET,POST}=createMemoryHandlers({
 env:process.env,
 isOwner:isCoreOwnerId,
 async verifiedUser(){
  const {data,error}=await (await createClient()).auth.getUser();
  return error?null:data.user;
 },
 async read(user,signal){
  return await createAdminClient().from("nexus_memory_snapshots")
   .select("revision,records").eq("user_id",user.id).abortSignal(signal).maybeSingle();
 },
 async write(user,snapshot,signal){
  return await createAdminClient().rpc("nexus_memory_snapshot_write",{p_user:user.id,p_expected:snapshot.revision,p_records:snapshot.records}).abortSignal(signal);
 }
});
export {GET,POST};
