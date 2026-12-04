import {providerCompletionStatus} from "./completion-state.ts";
import {completionNotice} from "../core/chat-profiles.ts";

type CompletionInput={
 finishReason:unknown;
 providerError?:boolean;
 streamed:boolean;
 receivedDone?:boolean;
 clientCancelled?:boolean;
 requestAborted:boolean;
 costAnomaly:boolean;
 reportedCost:number|undefined;
 reply:string;
 expectedModel:string;
 actualModel:string;
};

/** Shared policy for JSON and SSE replies. Billing settlement remains independent. */
export function classifyChatCompletion(input:CompletionInput){
 const disconnected=input.requestAborted||input.clientCancelled===true;
 const missingEnd=input.streamed&&input.receivedDone!==true;
 // A stop frame without the terminal SSE marker is not a confirmed complete response.
 const reason=input.providerError||(missingEnd&&input.finishReason==="stop")?"error":input.finishReason;
 const status=providerCompletionStatus(reason);
 const hasReply=Boolean(input.reply.trim());
 return {
  status,
  notice:completionNotice(reason)??(missingEnd&&!reason?"Model bağlantısı yanıt tamamlanmadan kapandı.":undefined),
  recordHealth:!disconnected&&(!input.streamed||reason==="stop"||reason==="length"||reason==="error"||missingEnd),
  healthy:hasReply&&!input.costAnomaly&&(reason==="stop"||reason==="length"),
  // Unknown provider cost must not be represented as a confirmed free cached answer.
  cacheable:!disconnected&&!missingEnd&&!input.costAnomaly&&input.reportedCost===0&&
   status==="complete"&&hasReply&&input.actualModel===input.expectedModel,
 };
}
