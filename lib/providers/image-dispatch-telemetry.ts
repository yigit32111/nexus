/** Fixed low-cardinality diagnostic fields. No prompt, user ID, credential,
 * upstream payload or arbitrary error string is ever logged. */
const knownReasons=new Set(["unauthorized","invalid_origin","account_changed","disabled","invalid_request","cancelled","rate_limited","budget_unavailable","busy","provider_credit","provider_rate_limited","provider_rejected","provider_timeout","provider_unavailable","invalid_response","openai_quota","openai_key_invalid","openai_access_denied","openai_model_access","openai_rate_limit","wrong_endpoint","semantic_handoff","ambiguous_intent","intent_unavailable","persisted","session_preview"]);
export function imageDispatchReason(value:unknown){
 return typeof value==="string"&&knownReasons.has(value)?value:"unknown_failure";
}
export function imageDispatchEvent(result:"success"|"blocked"|"failed",reason:unknown){
 return {tool_intent:"image",tool_dispatch_result:result,image_dispatch_reason:imageDispatchReason(reason)};
}
export function recordImageDispatch(result:"success"|"blocked"|"failed",reason:unknown){
 console.info("nexus_tool_dispatch",imageDispatchEvent(result,reason));
}
