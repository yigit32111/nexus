/** Rollout is not an entitlement upgrade. The account must already be authenticated. */
type Flags={NEXUS_DURABLE_MEMORY_ENABLED?:string;NEXUS_DURABLE_MEMORY_ALL_USERS?:string};
export function memoryAccessAllowed(env:Flags,verifiedId:unknown,owner:boolean){
 return env.NEXUS_DURABLE_MEMORY_ENABLED==="true"&&typeof verifiedId==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(verifiedId)&&(owner||env.NEXUS_DURABLE_MEMORY_ALL_USERS==="true");
}
export function matchesMemoryAccount(verifiedId:string,expected:unknown){
 return typeof expected==="string"&&expected===verifiedId;
}
