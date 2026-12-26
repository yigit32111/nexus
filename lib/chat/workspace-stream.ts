import {hasVisibleReply} from "./message-content.ts";
import {titleForTurn} from "./chat-title.ts";
import type {ChatSendOptions} from "./chat-request.ts";
import {createStreamBatcher} from "../core/stream-batcher.ts";
import {newChatResponseState, consumeChatResponse} from "./response-transport.ts";
import {streamMessagePatch} from "./stream-message-state.ts";
import type {WorkspaceSession} from "./use-workspace-session.ts";

type StreamOptions = {
  targetChatId: string;
  assistantId: string;
  userText: string;
  requestModel: string;
  controller: AbortController;
  opts?: ChatSendOptions;
  history: Pick<WorkspaceSession["history"], "setChats" | "updateChat">;
  setNotice: (message: string) => void;
  recordUsage: (model:string, promptTokens:number, completionTokens:number) => void;
  restoreAttachments: () => void;
};

// Direct responses own one mutable transport and publish immutable React snapshots.
export function createWorkspaceStream({
  targetChatId, assistantId, userText, requestModel, controller, opts, history,
  setNotice, recordUsage, restoreAttachments,
}: StreamOptions) {
  const {setChats, updateChat} = history;
  const state=newChatResponseState();
  const batcher=createStreamBatcher(()=>{
    // Snapshot before enqueueing React state; never read mutable stream variables inside an updater.
    const patch=streamMessagePatch(state);
    const updatedAt=Date.now();
    setChats(prev=>prev.map(c=>c.id!==targetChatId?c:{...c,updatedAt,messages:c.messages.map(m=>m.id===assistantId?{...m,...patch}:m)}));
  });

  async function consume(res: Response) {
    let lastVoiceContent="";
    await consumeChatResponse(res,state,{
      onUpdate:()=>{
        batcher.push();
        if(opts?.liveVoice&&opts.onVoiceProgress&&!state.done&&!state.protocolError&&!controller.signal.aborted&&state.content!==lastVoiceContent){
          lastVoiceContent=state.content;
          opts.onVoiceProgress(state.content);
        }
      },
      onNotice:setNotice,
      onUsage:(model,metrics)=>recordUsage(model||requestModel||"default",metrics.promptTokens,metrics.completionTokens),
    });
    if(state.completionStatus==="interrupted"&&hasVisibleReply(state.content))setNotice("Yanıt kesildi. Alınan bölüm korundu.");
    batcher.cancel(); // final update carries every received chunk and metadata
    if (!hasVisibleReply(state.content)) {
      if(state.completionStatus==="interrupted")restoreAttachments();
      state.content = "Yanıt alınamadı. Modeli değiştirip tekrar dene.";
    }

    updateChat(targetChatId, (c) => ({
      ...c,
      title: titleForTurn(c.title,userText),
      updatedAt: Date.now(),
      messages: c.messages.map((m) =>
        m.id === assistantId
          ? {
              ...m,
              ...streamMessagePatch(state,true),
            }
          : m
      ),
    }));
  }
  return {state, batcher, consume};
}
