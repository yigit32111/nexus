import {validSpecialOrigin} from "../providers/special-origin.ts";

type AppOrigins={NEXT_PUBLIC_APP_URL?:string;RENDER_EXTERNAL_URL?:string};

// Cookie-backed APIs must not rely solely on Fetch Metadata. Safari and some
// embedded browsers send Origin without Sec-Fetch-Site. Provider webhooks use
// their own signature checks and the MCP transports have separate policies.
export function allowedBrowserWrite(req:Request,path:string,env:AppOrigins){
 if(!path.startsWith("/api/")||["GET","HEAD","OPTIONS"].includes(req.method))return true;
 if(["/api/mcp","/api/developer-mcp","/api/billing/webhook"].includes(path))return true;
 const site=req.headers.get("sec-fetch-site");
 if(site&&site!=="same-origin"&&site!=="none")return false;
 // Non-browser API clients without this header still need normal route auth.
 if(!req.headers.has("origin"))return true;
 return validSpecialOrigin(req,env);
}
