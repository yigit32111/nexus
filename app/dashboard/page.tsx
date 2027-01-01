import {redirect} from "next/navigation";
import {createClient} from "../../utils/supabase/server";
import {createAdminClient} from "../../utils/supabase/admin";
import {publicWallet} from "../../lib/core/usage-balance";
import {isCoreOwnerId} from "../../lib/core/permissions";
import {balance} from "../../lib/billing/server";
import {DashboardPanel} from "./panel";
export const dynamic="force-dynamic";
export default async function DashboardPage({searchParams}:{searchParams:Promise<{section?:string|string[]}>}){
 const initialSection=(await searchParams).section==="credits"?"credits":"overview";
 const client=await createClient();
 const {data:{user},error}=await client.auth.getUser();
 if(error||!user)redirect(initialSection==="credits"?"/login?next=%2Fdashboard%3Fsection%3Dcredits":"/login?next=/dashboard");
 const now=new Date(), start=new Date(now.getTime()-30*86400000).toISOString();
 // Never accept an account ID from the browser; project-wide metrics are not available here.
 const usage=await (async()=>{try{
  const {data,error,count}=await createAdminClient().from("nexus_usage_logs").select("created_at,model,prompt_tokens,completion_tokens,cost_microusd",{count:"exact"}).eq("user_id",user.id).gte("created_at",start).lte("created_at",now.toISOString()).order("created_at",{ascending:false}).order("id",{ascending:false}).limit(1000);
  return error?null:{rows:data??[],count};
 }catch{return null}})();
 const wallet=await balance(user.id).catch(()=>null);
 return <DashboardPanel account={user.id} rows={usage?.rows??[]} count={usage?.count??null} available={usage!==null} now={now.toISOString()} wallet={publicWallet(wallet,isCoreOwnerId(user.id))} initialSection={initialSection}/>;
}
