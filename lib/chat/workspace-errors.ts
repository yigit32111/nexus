import {AutoUnavailableError} from "./response-transport.ts";
import type {WorkspaceSession} from "./use-workspace-session.ts";
import type {createWorkspaceStream} from "./workspace-stream.ts";

type Failure = {
  error: unknown;
  aborted: boolean;
  targetChatId: string;
  assistantId: string;
  stream: ReturnType<typeof createWorkspaceStream>;
  updateChat: WorkspaceSession["history"]["updateChat"];
  restoreAttachments: () => void;
  offerRecovery: () => void;
  setNotice: (message: string) => void;
};

// A direct stream may have delivered text already. Never drop a partial reply
// or turn a manual recovery action into an automatic retry.
export function handleStreamFailure({error, aborted, targetChatId, assistantId, stream,
  updateChat, restoreAttachments, offerRecovery, setNotice}: Failure) {
  const {batcher, state} = stream;
  if (aborted || (typeof error === "object" && error !== null && "name" in error && error.name === "AbortError")) {
    batcher.flush();
    batcher.cancel();
    if(state.content.trim())updateChat(targetChatId,c=>({...c,messages:c.messages.map(m=>m.id===assistantId?{...m,content:state.content,reasoning:state.reasoning,modelId:state.model,completionStatus:"stopped"}:m)}));
    if(!state.content.trim()&&!state.ragSources.length&&!state.webSources.length){
      updateChat(targetChatId,c=>({...c,messages:c.messages.filter(m=>m.id!==assistantId)}));
    }
    setNotice("Yanıt oluşturma durduruldu.");
  } else {
    batcher.cancel();
    const message = error instanceof Error ? error.message : "Bilinmeyen hata";
    if(!state.content.trim())restoreAttachments();
    if(error instanceof AutoUnavailableError && !state.content) offerRecovery();
    if(state.content.trim())setNotice("Bağlantı kesildi. Alınan yanıt korundu.");
    updateChat(targetChatId, (c) => ({
      ...c,
      updatedAt: Date.now(),
      messages: c.messages.map((m) =>
        m.id === assistantId
          ? {
              ...m,
              content: state.content.trim()?state.content:`**İstek tamamlanamadı**\n${message}`,
              reasoning:state.reasoning,
              modelId:state.model,
              completionStatus:"interrupted",
            }
          : m
      ),
    }));
  }
}
