import {EMPTY_USAGE_STATS,type Prefs} from "../../types/nexus.ts";

// These are local display counters, not the billing ledger.
export function recordChatUsage(p:Prefs,model:string,promptTokens:number,completionTokens:number,today:string):Prefs {
  const prev = p.usageStats || EMPTY_USAGE_STATS;
  const modelPrev = prev.byModel?.[model] || { messages: 0, tokens: 0 };
  return {
    ...p,
    usageStats: {
      totalMessages: prev.totalMessages + 1,
      totalPromptTokens: prev.totalPromptTokens + promptTokens,
      totalCompletionTokens: prev.totalCompletionTokens + completionTokens,
      totalImages: prev.totalImages,
      byModel: {
        ...prev.byModel,
        [model]: {
          messages: modelPrev.messages + 1,
          tokens: modelPrev.tokens + promptTokens + completionTokens,
        },
      },
      daily: {
        ...prev.daily,
        [today]: (prev.daily?.[today] || 0) + 1,
      },
    },
  };
}
