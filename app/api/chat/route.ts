import type {NextRequest} from "next/server";
import {fail} from "../../../lib/chat/route-error";
import {createChatTimings} from "../../../lib/chat/timings";
import {validateChatRequest} from "../../../lib/chat/server/validation";
import {planChat} from "../../../lib/chat/server/planning";
import {prepareChatContext} from "../../../lib/chat/server/context";
import {authorizeChatModel} from "../../../lib/chat/server/access";
import {routeChat} from "../../../lib/chat/server/routing";
import {runChatInference} from "../../../lib/chat/server/inference";
import {respondToChat} from "../../../lib/chat/server/response";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const requestStarted=Date.now();
  const requestId = crypto.randomUUID();
  const timings = createChatTimings();
  const {failureStage} = timings;
  try {
    const input = await validateChatRequest(req, timings, requestStarted, requestId);
    if (input instanceof Response) return input;

    const plan = await planChat(input);
    if (plan instanceof Response) return plan;

    const context = await prepareChatContext(input, plan);
    if (context instanceof Response) return context;

    const access = await authorizeChatModel(input, plan, context);
    if (access instanceof Response) return access;

    const selection = await routeChat(input, plan, context, access);
    if (selection instanceof Response) return selection;

    const inference = await runChatInference(input, plan, context, access, selection);
    if (inference instanceof Response) return inference;

    return await respondToChat(input, plan, context, access, selection, inference);
  } catch (error: any) {
    if(error?.message==="CORE_CANCELLED_BEFORE_DISPATCH")return fail("İstek iptal edildi.",499);
    console.error("NEXUS CHAT ERROR",{
      requestId,stage:failureStage(error),durationMs:Date.now()-requestStarted,
      code:error?.name==="TimeoutError"?"timeout":error?.name==="AbortError"?"aborted":"unexpected"
    });
    if (error?.name === "TimeoutError" || error?.name === "AbortError") {
      return fail("İstek zaman aşımına uğradı.", 504);
    }
    return fail("Beklenmeyen sunucu hatası oluştu.", 500);
  }
}
