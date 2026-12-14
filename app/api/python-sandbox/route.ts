import {pythonSandboxHtml,pythonSandboxPolicy} from "../../../lib/workspace/python-sandbox";
export const runtime="nodejs";
export function GET(){
 return new Response(pythonSandboxHtml(),{headers:{"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":pythonSandboxPolicy(),"X-Frame-Options":"SAMEORIGIN","Referrer-Policy":"no-referrer","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Permissions-Policy":"camera=(), microphone=(), geolocation=()"}});
}
