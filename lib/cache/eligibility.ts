import { resolveFact } from "./catalog.ts";
type Fields = Record<string, unknown>;
const keys = (o: Fields, s: string) =>
  Object.keys(o).every((k) => s.split(" ").includes(k));
export function determineEligibility(body: Fields) {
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
    !keys(rows[0], "role content") ||
    !p ||
    p.quickAnswer !== true ||
    (body.attachments &&
      (!Array.isArray(body.attachments) || body.attachments.length))
  )
    return "NEVER_CACHE";
  if (
    !keys(
      body,
      "stream model messages preferences attachments chatId projectId memory semanticImageRouting useExtra modelSupportsVision modelSupportsTemperature",
    ) ||
    body.memory ||
    body.projectId ||
    body.semanticImageRouting ||
    body.useExtra ||
    !keys(
      p,
      "quickAnswer quickSemantic quickDetails chatSpendingPreference thinkingMode style tone temperature memoryMode memoryForgetBefore skipHistorySummary projectResearch cloudMemory cloudMemoryAccountId openaiMemory historyRecall workspaceArea smartContext semanticEmbeddings systemPrompt gemId gemInstruction webSearch webAccess skipResponseCache codeExecution liveVoice",
    ) ||
    p.workspaceArea !== "chat" ||
    p.memoryMode !== "off" ||
    p.style !== "balanced" ||
    p.tone !== "natural" ||
    p.thinkingMode !== "balanced" ||
    p.temperature !== 0.7 ||
    "projectResearch cloudMemory openaiMemory historyRecall semanticEmbeddings systemPrompt gemId gemInstruction webSearch webAccess skipResponseCache codeExecution liveVoice"
      .split(" ")
      .some((k) => p[k])
  )
    return "PRIVATE_ONLY";
  return resolveFact(rows[0].content) ? "PUBLIC_CACHEABLE" : "NEVER_CACHE";
}
