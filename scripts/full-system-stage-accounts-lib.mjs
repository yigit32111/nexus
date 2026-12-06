import {randomUUID,randomBytes} from "node:crypto";
export const dedicatedStageRef="hscpivhzzpmrgiexzkcx";
export function stagingAccountInput(source){
 if(source.NEXUS_TEST_PROVISION_ACCOUNTS!=="yes"||source.NEXUS_TEST_ISOLATED_ONLY!=="yes"||source.NEXUS_TEST_STAGE_PROJECT_REF!==dedicatedStageRef)throw Error("Dedicated staging account provisioning must be explicitly enabled.");
 if(!/^[a-f0-9]{40}$/.test(source.NEXUS_TEST_BUILD_COMMIT??""))throw Error("Exact candidate commit required.");
 return {a:makeSyntheticAccount(),b:makeSyntheticAccount()};
}
function makeSyntheticAccount(){
 return {email:"nexus-stage-"+randomUUID()+"@example.com",password:randomBytes(32).toString("base64url")+"Aa1!"};
}
export function validSyntheticAccount(value){
 return !!value&&typeof value.email==="string"&&/^nexus-stage-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}@example\.com$/.test(value.email)&&typeof value.password==="string"&&/^[A-Za-z0-9_-]{43}Aa1!$/.test(value.password);
}
export function stageLoginPair(source){
 if(source.NEXUS_TEST_PROVISION_ACCOUNTS!=="yes")return null;
 if(source.NEXUS_TEST_STAGE_PROJECT_REF!==dedicatedStageRef)throw Error("Automatic login is restricted to the dedicated staging project.");
 const a={email:source.NEXUS_TEST_SYNTHETIC_EMAIL_A,password:source.NEXUS_TEST_SYNTHETIC_PASSWORD_A},b={email:source.NEXUS_TEST_SYNTHETIC_EMAIL_B,password:source.NEXUS_TEST_SYNTHETIC_PASSWORD_B};
 if(!validSyntheticAccount(a)||!validSyntheticAccount(b)||a.email===b.email||a.password===b.password)throw Error("Two freshly generated synthetic credentials required.");
 return [a,b];
}
export function safeStageLimits(rows){
 const r=Array.isArray(rows)&&rows.length===1?rows[0]:null;
 return !!r&&r.paid_enabled===false&&r.user_budget_microusd===0&&r.global_budget_microusd===0&&r.user_images===0&&r.global_images===0&&Number.isInteger(r.user_requests)&&r.user_requests>=1&&r.user_requests<=12&&Number.isInteger(r.global_requests)&&r.global_requests>=1&&r.global_requests<=24;
}
