"use client";
import {useMemo, type RefObject} from "react";
import {ArrowDown, Sparkles} from "lucide-react";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import type { WorkspaceArea } from "../lib/workspace/student-workspace";
import {ConversationFind} from "./ConversationFind";
import {GoldThreads} from "./GoldThreads";
import {useConversationScroll, type SearchTarget} from "../lib/chat/use-conversation-scroll";
import {useRowAction} from "../lib/chat/use-row-action";
import type { Chat, Gem } from "../types/nexus";
import { isVisibleMessage } from "../lib/chat/message-content";
import { StarterPrompts } from "./StarterPrompts";
import { NexusLogo, NexusWordmark } from "./NexusBrand";
import { renderGemIcon } from "./Sidebar";
import { MessageRow, type MessageActions } from "./MessageRow";

type MessageListProps = MessageActions & {
  activeChat: Chat | null; workActive?:boolean; workContent?:React.ReactNode;
  searchTarget?: SearchTarget;
  onCloseFind?:()=>void;
  area?: WorkspaceArea;
  imageEnabled?: boolean;
  activeGem?: Gem;
  email: string;
  busy: boolean;
  streamingMessageId: string | null;
  endRef: RefObject<HTMLDivElement | null>;
  onSelectStarterPrompt: (prompt: string) => void;
  onTriggerFileUpload: () => void;
};

export function MessageList({
  activeChat, workActive, workContent,
  searchTarget,
  onCloseFind,
  area="chat",
  imageEnabled=false,
  activeGem,
  email,
  busy,
  streamingMessageId,
  endRef,
  onSelectStarterPrompt,
  onTriggerFileUpload,
  ...actions
}: MessageListProps) {
 const {t,language}=useInterfaceLanguage();
  const chatId=activeChat?.id;
  const {scrollRef,contentRef,targetRef,onConversationScroll,showJump,jumpToLatest}=useConversationScroll(chatId,searchTarget);
  const messages=activeChat?.messages;
  const visibleMessages=useMemo(()=>
    messages?.filter((message,index)=>isVisibleMessage(message,index,streamingMessageId)) || [],
  [messages,streamingMessageId]);
  const onCopyText=useRowAction(actions.onCopyText);
  const onEditMessage=useRowAction(actions.onEditMessage);
  const onSpeakText=useRowAction(actions.onSpeakText);
  const onRegenerate=useRowAction(actions.onRegenerate);
  const onQuickRefine=useRowAction(actions.onQuickRefine);
  const onContinue=useRowAction(actions.onContinue);
  const onForkMessage=useRowAction(actions.onForkMessage);
  const onFeedback=useRowAction(actions.onFeedback);
  const onOpenCanvas=useRowAction(actions.onOpenCanvas);

  // Stable action wrappers let draft edits reuse the committed list of elements.
  const messageRows=useMemo(()=>visibleMessages.map((message,index,arr) => (
          <MessageRow key={message.id} message={message}
            previous={message.role==="assistant"?arr[index-1]:undefined}
            isLastAssistant={message.role==="assistant"&&index===arr.length-1}
            isStreaming={streamingMessageId===message.id}
            targetRef={searchTarget?.chatId===chatId&&searchTarget?.messageId===message.id?targetRef:undefined}
            area={area} activeGem={activeGem} hasProject={Boolean(activeChat?.projectId)}
            title={area==="work"?activeChat?.title:undefined} email={email} busy={busy}
            onCopyText={onCopyText} onEditMessage={onEditMessage} onSpeakText={onSpeakText}
            onRegenerate={onRegenerate} onQuickRefine={onQuickRefine} onContinue={onContinue}
            onForkMessage={onForkMessage} onFeedback={onFeedback} onOpenCanvas={onOpenCanvas}/>
        )),
    [visibleMessages,streamingMessageId,searchTarget?.chatId,searchTarget?.messageId,chatId,targetRef,
      area,activeGem,activeChat?.projectId,activeChat?.title,email,busy,onCopyText,onEditMessage,onSpeakText,
      onRegenerate,onQuickRefine,onContinue,onForkMessage,onFeedback,onOpenCanvas]);

  return (
    <div className="conversation-viewport">
    {onCloseFind&&chatId&&<ConversationFind key={chatId} messages={visibleMessages}
      scrollRef={scrollRef} onReveal={onConversationScroll} onClose={onCloseFind}/>}
    <div className="conversation-scroll" ref={scrollRef} onScroll={onConversationScroll} tabIndex={-1} role="region" aria-label={t("Sohbet mesajları")}>
      {activeChat && !workActive && visibleMessages.length === 0 && (
        <section className="welcome-panel">
          {activeGem ? (
            <div className="active-gem-banner">
              <div className="active-gem-icon">{renderGemIcon(activeGem.icon, 22)}</div>
              <div>
                <span className="gem-tag">
                  {t("AKTİF GEM ASİSTANI")}
                  {activeGem.documents?.length
                    ? ` · ${activeGem.documents.length} REFERANS DOSYA`
                    : ""}
                </span>
                <h2>{activeGem.name}</h2>
                <p>{activeGem.description}</p>
              </div>
            </div>
          ) : (
            <>
              <div className="nexus-welcome-logo"><GoldThreads/><NexusWordmark hero size={140}/></div>
              <h1>{area==="work"?(language==="en"?"Learn. Research. Create.":"Öğren. Araştır. Üret."):(language==="en"?"Let’s talk.":"Sohbet edelim.")}</h1>
              <p>{area==="work"?(language==="en"?"Your AI workspace for studying and building projects.":"Derslerin ve projelerin için yapay zekâ çalışma alanı."):t("Bugün ne üzerinde çalışalım?")}</p>
            </>
          )}

          <StarterPrompts area={area} imageEnabled={imageEnabled} onSelectStarterPrompt={onSelectStarterPrompt} onTriggerFileUpload={onTriggerFileUpload}/>
        </section>
      )}

      <div className="messages-area" ref={contentRef}>
        {messageRows}
        {workContent}
        {busy && !streamingMessageId && (
          <div className="thinking-row">
            <div className="message-avatar nexus-avatar">
              <Sparkles size={16} />
            </div>
            <div>
              <b>NEXUS hazırlıyor</b>
              <div className="thinking-dots">
                <i />
                <i />
                <i />
              </div>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>
    </div>
    {chatId&&showJump&&<button type="button" className="chat-jump-latest" aria-label={t("En yeni mesaja dön")} title={t("En yeni mesaja dön")} onClick={jumpToLatest}>
      <ArrowDown size={20} aria-hidden="true"/>
    </button>}
    </div>
  );
}
