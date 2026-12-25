import {generationLogFields, generationLoggingAllowed} from "../provider-generation-id";
import {isCoreOwnerId} from "../../core/permissions";
import {writeUsageLog} from "../../../utils/supabase/admin";
import type {ChatInput} from "./validation";

type Usage = {prompt_tokens?: unknown; completion_tokens?: unknown} | undefined;
type CompletionLog = {
  model: string;
  feature: "live" | "rag" | "chat";
  usage: Usage;
  promptEstimate: number;
  completionEstimate: number;
  cost_microusd?: number;
  generationId: unknown;
};

function tokens(value: unknown, estimate: number) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : estimate;
}

// Telemetry is keyed by the server's request ID. Estimates never settle a hold.
export function persistChatUsage({requestId, user}: Pick<ChatInput, "requestId" | "user">, log: CompletionLog) {
  const enabled = generationLoggingAllowed(process.env, isCoreOwnerId(user.id), user.is_anonymous === true);
  return writeUsageLog({
    id: requestId,
    user_id: user.id,
    model: log.model,
    provider: "OPENROUTER",
    feature: log.feature,
    prompt_tokens: tokens(log.usage?.prompt_tokens, log.promptEstimate),
    completion_tokens: tokens(log.usage?.completion_tokens, log.completionEstimate),
    cost_microusd: log.cost_microusd,
    ...generationLogFields(log.generationId, enabled),
  });
}
