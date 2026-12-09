import {verifyHostedCsp} from "./hosted-csp-acceptance-lib.mjs";
try{
 const result=await verifyHostedCsp({expectedCommit:process.env.NEXUS_ACCEPTANCE_BUILD_COMMIT,auth:process.env.NEXUS_ACCEPTANCE_AUTH_CSP==="yes",publicInfo:process.env.NEXUS_ACCEPTANCE_PUBLIC_INFO_CSP==="yes",shared:process.env.NEXUS_ACCEPTANCE_SHARED_CSP==="yes"});
 console.log(JSON.stringify(result));
}catch(error){
 // Do not emit response contents, headers, nonce values or cookies.
 console.error("Hosted CSP verification failed:",error instanceof Error&&/^(EXPECTED_BUILD_COMMIT_REQUIRED|BUILD_MISMATCH|HTTP_STATUS_\d{3}|(?:CSP_POLICY_INVALID|HTML_NONCE_MISMATCH|DOCUMENT_PRIVACY_INVALID) \/[a-z/-]*)$/.test(error.message)?error.message:"NETWORK_OR_TRANSPORT_ERROR");
 process.exitCode=1;
}
