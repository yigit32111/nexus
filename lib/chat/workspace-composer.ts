import {planWorkMessage,wantsCurrentWeb} from "../workspace/work-message.ts";
import {imageCreationPrompt} from "./tool-intent.ts";

import type {Chat, UploadAttachment} from "../../types/nexus.ts";
import type {ChatSendOptions} from "./chat-request.ts";
import type {WorkspaceArea} from "../workspace/student-workspace.ts";
import {planWork,semanticCandidate,type WorkPlan} from "../workspace/work-plan.ts";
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
  openWork:(plan:WorkPlan)=>void;
  suggestWork:()=>void;
  setNotice: (message: string) => void;
  setModelPickerOpen: (value: boolean) => void;

  send: (text?: string, opts?: ChatSendOptions) => Promise<string>;
};

export function composerActions({
  composer, area, activeChat, activeId, busy, files, abortRef, attachmentReadRef,
  forwardWorkDraft, textareaRef, recovery, openWork, suggestWork, setNotice, setModelPickerOpen,
  send,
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
    if(area==="chat"&&!editingMessageId&&input.trim()&&planWork(input,activeChat?.messages)){forwardWorkDraft.current={id:activeId,text:input};setNotice("Bu işlem Çalışma moduna ait. Çalışma’ya geçerek mevcut isteğini gönderebilirsin.");return;}
    if(area==="work"&&!busy&&!abortRef.current&&!attachmentReadRef.current&&!editingMessageId&&activeChat&&!activeChat.gemId&&!activeChat.projectId&&!imageCreationPrompt(input)){
      if(files.length===1&&files[0].type==="application/pdf"&&/not defteri|okuyucu|sayfa sayfa|işaretle|highlight|annotate/i.test(input)){
        openWork({tool:"pdf-reader",request:input});return;
      }
      if(files.length===1&&["text/plain","text/csv"].includes(files[0].type)){
        const intent=planWork(input);
        if(intent?.steps&&!intent.steps.includes("research")){
          try{
            const bytes=Uint8Array.from(atob(files[0].dataUrl.split(",")[1]),c=>c.charCodeAt(0));
            const context=new TextDecoder("utf-8",{fatal:true}).decode(bytes);
            if(context.length<=5000&&context.trim()){openWork({...intent,context});return;}
          }catch{/* Other encodings stay on the regular attachment path. */}
        }
      }
      if(!files.length){
        const intent=planWorkMessage(input,activeChat.messages);
        if(intent){openWork(intent);return;}
        if(!wantsCurrentWeb(input)&&semanticCandidate(input)){suggestWork();return;}
      }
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
