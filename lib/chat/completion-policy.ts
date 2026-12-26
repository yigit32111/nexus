import {hasAssistantReply} from "./message-content.ts";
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
 outputLimit?:number;
 outputLimitReason?:"budget"|"model"|"profile";
 paid?:boolean;
};

/** Shared policy for JSON and SSE replies. Billing settlement remains independent. */
export function classifyChatCompletion(input:CompletionInput){
 const disconnected=input.requestAborted||input.clientCancelled===true;
 const missingEnd=input.streamed&&input.receivedDone!==true;
 // A stop frame without the terminal SSE marker is not a confirmed complete response.
 const hasReply=hasAssistantReply(input.reply);
 const reason=input.providerError||((missingEnd||!hasReply)&&input.finishReason==="stop")?"error":input.finishReason;
 const status=providerCompletionStatus(reason);
 const lengthNotice=reason==="length"&&Number.isSafeInteger(input.outputLimit)&&input.outputLimit!>0
  ? "Yanıt çıktı sınırına ulaştı. Bu istek için ayrılan üst sınır: "+input.outputLimit+" token."+
    (input.outputLimitReason==="budget"?" Mevcut bütçe daha uzun bir isteğe izin vermedi.":"")+
    (input.paid?" Devam etmek yeni bir ücretli istek oluşturabilir.":" Kaldığın yerden devam edebilirsin.")
  : undefined;
 return {
  status,
  notice:lengthNotice??completionNotice(reason)??(missingEnd&&!reason?"Model bağlantısı yanıt tamamlanmadan kapandı.":undefined),
  recordHealth:!disconnected&&(!input.streamed||reason==="stop"||reason==="length"||reason==="error"||missingEnd),
  healthy:hasReply&&!input.costAnomaly&&(reason==="stop"||reason==="length"),
  // Unknown provider cost must not be represented as a confirmed free cached answer.
  cacheable:!disconnected&&!missingEnd&&!input.costAnomaly&&input.reportedCost===0&&
   status==="complete"&&hasReply&&input.actualModel===input.expectedModel,
 };
}
