/** Accept only the configured public app/Render origin, not arbitrary forwarded hosts. */
export function validSpecialOrigin(req:Request,env:{NEXT_PUBLIC_APP_URL?:string;RENDER_EXTERNAL_URL?:string}){
 const site=req.headers.get("sec-fetch-site");
 if(site&&site!=="same-origin"&&site!=="none")return false;
 const origin=req.headers.get("origin");
 if(!origin||origin==="null")return false;
 const configured=[env.NEXT_PUBLIC_APP_URL,env.RENDER_EXTERNAL_URL].filter(Boolean);
 for(const value of configured.length?configured:[req.url]){
  try{const url=new URL(value!);if((url.protocol==="https:"||url.protocol==="http:")&&origin===url.origin)return true;}catch{/* invalid deployment configuration */}
 }
 return false;
}
