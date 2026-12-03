/** Limited test rollout: does not grant entitlement, admin privileges, or cross-account access. */
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function alpha4CanaryAccountAllowed(env:Readonly<Record<string,string|undefined>>,verifiedId:unknown):boolean{
 if(typeof verifiedId!=="string"||!UUID.test(verifiedId))return false;
 const raw=env.NEXUS_ALPHA4_CANARY_ACCOUNT_IDS;
 if(!raw||raw.length>100)return false;
 const ids=raw.split(",").map(id=>id.trim().toLowerCase());
 if(ids.length>2||ids.some(id=>!UUID.test(id))||new Set(ids).size!==ids.length)return false;
 return ids.includes(verifiedId.toLowerCase());
}
