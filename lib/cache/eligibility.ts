import { resolveFact, type Fact } from "./catalog.ts";
type Fields = Record<string, unknown>;
const fields = (s: string) => new Set(s.split(" "));
const keys = (o: Fields, permitted: Set<string>) => Object.keys(o).every((k) => permitted.has(k));
const messageFields = fields("role content");
const requestFields = fields(
  "stream model messages preferences attachments chatId projectId memory semanticImageRouting useExtra modelSupportsVision modelSupportsTemperature",
);
const preferenceFields = fields(
  "ownerQuickReply quickAnswer quickSemantic quickDetails chatSpendingPreference thinkingMode style tone temperature memoryMode memoryForgetBefore skipHistorySummary projectResearch cloudMemory cloudMemoryAccountId openaiMemory historyRecall workspaceArea smartContext semanticEmbeddings systemPrompt gemId gemInstruction webSearch webAccess skipResponseCache codeExecution liveVoice",
);
const privateContext =
  "projectResearch cloudMemory openaiMemory historyRecall semanticEmbeddings systemPrompt gemId gemInstruction webSearch webAccess skipResponseCache codeExecution liveVoice".split(
    " ",
  );

type Classification =
  { scope: "PUBLIC_CACHEABLE"; fact: Fact; raw: string } | { scope: "NEVER_CACHE" | "PRIVATE_ONLY" };

// The owner can use their own published replies in ordinary text chats.
// Never use history, memory or a personal provider to build a match key.
// This marker indicates the kind of turn, not the identity of the sender.
export function ownerQuestion(body: Fields): string | undefined {
  const p = body.preferences as Fields;
  const last = Array.isArray(body.messages) ? body.messages.at(-1) : undefined;
  if (
    p?.ownerQuickReply !== true ||
    p.workspaceArea !== "chat" ||
    body.funding !== undefined ||
    body.personalRequestId !== undefined ||
    typeof body.model !== "string" ||
    body.model.trim().startsWith("byok/") ||
    body.temporary ||
    body.projectId ||
    body.semanticImageRouting ||
    (body.attachments && (!Array.isArray(body.attachments) || body.attachments.length)) ||
    !keys(body, requestFields) ||
    !keys(p, preferenceFields) ||
    p.systemPrompt ||
    p.gemId ||
    p.gemInstruction ||
    p.projectResearch ||
    p.skipResponseCache ||
    p.webAccess ||
    p.webSearch ||
    p.codeExecution ||
    p.liveVoice ||
    last?.role !== "user" ||
    typeof last.content !== "string" ||
    !keys(last, messageFields)
  )
    return;
  return last.content;
}

// Public catalog and shared replies retain the opt-in, single-turn conditions.
export function standaloneQuestion(
  body: Fields,
): { scope: "STANDALONE"; raw: string } | { scope: "NEVER_CACHE" | "PRIVATE_ONLY" } {
  const p = body.preferences as Fields,
    rows = body.messages;
  if (
    body.funding !== undefined ||
    body.model !== "auto" ||
    body.personalRequestId ||
    body.temporary ||
    !Array.isArray(rows) ||
    rows.length !== 1 ||
    rows[0]?.role !== "user" ||
    typeof rows[0].content !== "string" ||
    !keys(rows[0], messageFields) ||
    !p ||
    p.quickAnswer !== true ||
    (body.attachments && (!Array.isArray(body.attachments) || body.attachments.length))
  )
    return { scope: "NEVER_CACHE" };
  if (
    !keys(body, requestFields) ||
    body.memory ||
    body.projectId ||
    body.semanticImageRouting ||
    body.useExtra ||
    !keys(p, preferenceFields) ||
    p.workspaceArea !== "chat" ||
    p.memoryMode !== "off" ||
    p.style !== "balanced" ||
    p.tone !== "natural" ||
    p.thinkingMode !== "balanced" ||
    p.temperature !== 0.7 ||
    privateContext.some((k) => p[k])
  )
    return { scope: "PRIVATE_ONLY" };
  return { scope: "STANDALONE", raw: rows[0].content };
}

export function classifyRequest(body: Fields): Classification {
  const request = standaloneQuestion(body);
  if (request.scope !== "STANDALONE") return request;
  const { raw } = request;
  const fact = resolveFact(raw);
  return fact ? { scope: "PUBLIC_CACHEABLE", fact, raw } : { scope: "NEVER_CACHE" };
}

export function determineEligibility(body: Fields) {
  return classifyRequest(body).scope;
}
