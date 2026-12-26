import {imageCreationPrompt} from "./tool-intent.ts";
import type {useRouter} from "next/navigation";
import type {Chat, UploadAttachment} from "../../types/nexus.ts";
import type {ChatSendOptions} from "./chat-request.ts";
import type {WorkspaceArea} from "../workspace/student-workspace.ts";
import {routeWorkRequest, encodeWorkHandoff, WORK_REQUEST_KEY} from "../workspace/work-intent.ts";
import type {RefObject} from "react";
import type {WorkspaceSession} from "./use-workspace-session.ts";

type ComposerOptions = {
  composer: Pick<WorkspaceSession["history"]["composer"], "input" | "editingMessageId" | "needsFiles" | "startEdit">;
  area: WorkspaceArea;
  activeChat: Chat | null;
  userId: string;
  activeId: string;
  busy: boolean;
  files: UploadAttachment[];
  abortRef: RefObject<AbortController | null>;
  attachmentReadRef: RefObject<boolean>;
  forwardWorkDraft: RefObject<{id: string; text: string} | null>;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  recovery: {assistantId: string} | null;
  router: Pick<ReturnType<typeof useRouter>, "push">;
  setNotice: (message: string) => void;
  setModelPickerOpen: (value: boolean) => void;
  confirmCanvasReplacement: () => boolean;
  send: (text?: string, opts?: ChatSendOptions) => Promise<string>;
};

export function composerActions({
  composer, area, activeChat, userId, activeId, busy, files, abortRef, attachmentReadRef,
  forwardWorkDraft, textareaRef, recovery, router, setNotice, setModelPickerOpen,
  confirmCanvasReplacement, send,
}: ComposerOptions) {
  const {input, editingMessageId} = composer;

  function recoverTurn(manual:boolean) {
    if(busy || !activeChat || !recovery || recovery.assistantId!==activeChat.messages.at(-1)?.id)return;
    const turn=activeChat.messages.at(-2);
    if(turn?.role!=="user")return;
    if(input.trim() && input.trim()!==turn.content || editingMessageId && editingMessageId!==turn.id){
      setNotice("Önce mevcut taslağını tamamla.");return;
    }
    if(manual){
      composer.startEdit(turn);
      setModelPickerOpen(true);
      textareaRef.current?.blur();
      return;
    }
    void send(turn.content,{regenerateFrom:activeChat.messages.slice(0,-1),continuationModel:"auto"});
  }

  function submitComposer() {
    if(composer.needsFiles&&!files.length)return;
    if(area==="chat"&&!editingMessageId&&input.trim()&&routeWorkRequest(input)){forwardWorkDraft.current={id:activeId,text:input};setNotice("Bu işlem Çalışma moduna ait. Çalışma’ya geçerek mevcut isteğini gönderebilirsin.");return;}
    if(area==="work"&&!busy&&!abortRef.current&&!attachmentReadRef.current&&!files.length&&!editingMessageId&&activeChat&&!activeChat.gemId&&!activeChat.projectId&&!imageCreationPrompt(input)){
      const intent=routeWorkRequest(input);
      if(intent){if(!confirmCanvasReplacement())return;try{sessionStorage.setItem(WORK_REQUEST_KEY,encodeWorkHandoff(userId,intent));router.push("/workspace#"+intent.tool);return;}catch{setNotice("Çalışma aracı açılamadı; normal yanıt kullanılacak.");}}
    }
    if (editingMessageId && activeChat) {
      const idx = activeChat.messages.findIndex((m) => m.id === editingMessageId);
      if (idx >= 0) void send(undefined, { editIndex: idx });
      else setNotice("Düzenlenen mesaj artık bu sohbette bulunmuyor.");
      return;
    }
    void send();
  }

  return {submitComposer, recoverTurn};
}
