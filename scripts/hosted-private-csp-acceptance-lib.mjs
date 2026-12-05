const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export async function verifyPrivateCsp({session,expectedCommit,expectedAccount,confirmed=false}={}){
 const checks=[];
 const note=(name,passed)=>{checks.push({name,passed});return passed;};
 const report=()=>({commit:/^[0-9a-f]{40}$/.test(expectedCommit??"")?expectedCommit:null,checks,passed:checks.length>0&&checks.every(c=>c.passed)});
 if(!note("explicit_disposable_account_confirmation",confirmed&&uuid.test(expectedAccount??"")&&/^[0-9a-f]{40}$/.test(expectedCommit??"")))return report();
 const verifyBuild=async()=>{
  try{const r=await session.request("/manifest.webmanifest");return r.status===200&&r.headers["x-nexus-build-commit"]===expectedCommit;}catch{return false;}
 };
 const verifyIdentity=async()=>{
  try{const r=await session.request("/api/status");return r.status===200&&r.body?.accountId===expectedAccount&&r.body?.isAdmin===false;}catch{return false;}
 };
 if(!note("expected_build",await verifyBuild())||!note("expected_non_admin_account",await verifyIdentity()))return report();
 const nonces=new Set();
 for(let i=0;i<2;i++){
  let ok=false;
  try{
   const r=await session.request("/dashboard");
   const directives=(r.headers["content-security-policy"]??"").split(";").map(x=>x.trim());
   const scripts=directives.filter(x=>x.startsWith("script-src "));
   const nonce=scripts[0]?.match(/'nonce-([A-Za-z0-9+/]{22}==)'/)?.[1];
   const html=typeof r.html==="string"?r.html:"";
   const inline=[...html.matchAll(/<script\b([^>]*)>/gi)].filter(m=>!/\bsrc\s*=/.test(m[1]));
   ok=r.status===200&&scripts.length===1&&!!nonce&&scripts[0]==="script-src 'self' 'nonce-"+nonce+"'"&&!nonces.has(nonce)&&directives.includes("object-src 'none'")&&directives.includes("frame-ancestors 'none'")&&/\bno-store\b/i.test(r.headers["cache-control"]??"")&&/\bnoindex\b/i.test(r.headers["x-robots-tag"]??"")&&inline.length>0&&inline.every(m=>m[1].includes('nonce="'+nonce+'"'));
   if(ok)nonces.add(nonce);
  }catch{}
  if(!note("dashboard_document_"+(i+1),ok))return report();
 }
 note("same_account_at_finish",await verifyIdentity());
 note("same_build_at_finish",await verifyBuild());
 return report();
}
