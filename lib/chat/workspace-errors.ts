import {hasVisibleReply} from "./message-content.ts";
import {streamMessagePatch} from "./stream-message-state.ts";
import {AutoUnavailableError,chatFailureText} from "./response-transport.ts";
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
  const {batcher} = stream;
  // Snapshot the failed attempt before queuing React updates. A reasoning-only
  // or invisible body must take the same recovery path as an empty answer.
  const state={...stream.state,content:hasVisibleReply(stream.state.content)?stream.state.content:""};
  if (aborted || (typeof error === "object" && error !== null && "name" in error && error.name === "AbortError")) {
    batcher.flush();
    batcher.cancel();
    if(state.content||state.ragSources.length||state.webSources.length)updateChat(targetChatId,c=>({...c,messages:c.messages.map(m=>m.id===assistantId?{...m,...streamMessagePatch(state),completionStatus:"stopped"}:m)}));
    if(!state.content&&!state.ragSources.length&&!state.webSources.length){
      updateChat(targetChatId,c=>({...c,messages:c.messages.filter(m=>m.id!==assistantId)}));
    }
    setNotice("Yanıt oluşturma durduruldu.");
  } else {
    batcher.cancel();
    const message = chatFailureText(error);
    if(!state.content.trim())restoreAttachments();
    if(error instanceof AutoUnavailableError && !state.content) offerRecovery();
    if(state.content)setNotice("Bağlantı kesildi. Alınan yanıt korundu.");
    updateChat(targetChatId, (c) => ({
      ...c,
      updatedAt: Date.now(),
      messages: c.messages.map((m) =>
        m.id === assistantId
          ? {
              ...m,
              ...streamMessagePatch(state),
              content: state.content?state.content:`**İstek tamamlanamadı**\n${message}`,
              completionStatus:"interrupted",
            }
          : m
      ),
    }));
  }
}
