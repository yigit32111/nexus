import {hasWorkAccess} from "../../../../lib/billing/work-access";
import {isCoreOwnerId} from "../../../../lib/core/permissions";
import {createCanvasCloudHandlers} from "../../../../lib/workspace/canvas-cloud-http";
import {createClient} from "../../../../utils/supabase/server";
import {createAdminClient} from "../../../../utils/supabase/admin";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const {GET,POST}=createCanvasCloudHandlers({
 env:process.env,
 isOwner:isCoreOwnerId,
 async verifiedUser(){
  const {data,error}=await (await createClient()).auth.getUser();
  return !error&&data.user&&await hasWorkAccess(data.user.id)?data.user:null;
 },
 async read(account,signal){
  return await createAdminClient().from("nexus_canvas_snapshots").select("revision,doc").eq("user_id",account.id).abortSignal(signal).maybeSingle();
 },
 async write(account,snapshot,signal){
  return await createAdminClient().rpc("nexus_canvas_snapshot_write",{p_user:account.id,p_expected:snapshot.revision,p_doc:snapshot.doc}).abortSignal(signal);
 }
});
export {GET,POST};
