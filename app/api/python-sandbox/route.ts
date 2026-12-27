import {createClient} from "../../../utils/supabase/server";
import {hasWorkAccess,workRequired} from "../../../lib/billing/work-access";
import {pythonSandboxHtml,pythonSandboxPolicy} from "../../../lib/workspace/python-sandbox";
export const runtime="nodejs";
export async function GET(){
 const {data:{user},error}=await (await createClient()).auth.getUser();
 if(error||!user)return new Response(null,{status:401});
 if(!await hasWorkAccess(user.id))return workRequired();
 return new Response(pythonSandboxHtml(),{headers:{"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":pythonSandboxPolicy(),"X-Frame-Options":"SAMEORIGIN","Referrer-Policy":"no-referrer","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Permissions-Policy":"camera=(), microphone=(), geolocation=()"}});
}
