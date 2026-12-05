const origin="https://nexus-ifn5.onrender.com";
export async function verifyHostedCsp({expectedCommit,auth=false,publicInfo=false,shared=false,fetcher=fetch}={}){
 if(typeof expectedCommit!=="string"||!/^[0-9a-f]{40}$/.test(expectedCommit))throw Error("EXPECTED_BUILD_COMMIT_REQUIRED");
 const get=async(path,allowNotFound=false)=>{
  const response=await fetcher(origin+path,{method:"GET",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!response.ok&&!(allowNotFound&&response.status===404))throw Error("HTTP_STATUS_"+response.status);
  return response;
 };
 const checkBuild=async()=>{
  const response=await get("/manifest.webmanifest");
  await response.body?.cancel();
  if(response.headers.get("x-nexus-build-commit")!==expectedCommit)throw Error("BUILD_MISMATCH");
 };
 await checkBuild();
 const seen=new Set(),pages=[];
 for(const path of ["/","/welcome",...(auth?["/login","/reset-password"]:[]),...(publicInfo?["/plans","/help"]:[]),...(shared?["/share/not-a-share"]:[]),"/"]){
  const isShared=path==="/share/not-a-share";
  const response=await get(path,isShared);
  const policy=response.headers.get("content-security-policy")??"";
  const directives=policy.split(";").map(v=>v.trim());
  const scripts=directives.filter(v=>v.startsWith("script-src "));
  const nonce=scripts[0]?.match(/'nonce-([A-Za-z0-9+/]{22}==)'/)?.[1];
  if(scripts.length!==1||!nonce||scripts[0]!=="script-src 'self' 'nonce-"+nonce+"'"||!directives.includes("object-src 'none'")||!directives.includes("frame-ancestors 'none'")||!/\bno-store\b/i.test(response.headers.get("cache-control")??"")||seen.has(nonce)){
   await response.body?.cancel();
   throw Error("CSP_POLICY_INVALID "+path);
  }
  const robots=response.headers.get("x-robots-tag")??"";
  if(((path==="/login"||path==="/reset-password"||isShared)&&!/\bnoindex\b/i.test(robots))||((path==="/"||path==="/welcome"||path==="/plans"||path==="/help")&&/\bnoindex\b/i.test(robots))||(isShared&&response.headers.get("referrer-policy")!=="no-referrer")){
   await response.body?.cancel();
   throw Error("DOCUMENT_PRIVACY_INVALID "+path);
  }
  const html=await response.text();
  const inline=[...html.matchAll(/<script\b([^>]*)>/gi)].filter(m=>!/\bsrc\s*=/.test(m[1]));
  if(!inline.length||inline.some(m=>!m[1].includes('nonce="'+nonce+'"')))throw Error("HTML_NONCE_MISMATCH "+path);
  seen.add(nonce);pages.push(path);
 }
 await checkBuild();
 return {commit:expectedCommit,pages:pages.length,auth,publicInfo,shared,passed:true};
}
