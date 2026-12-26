"use client";
import dynamic from "next/dynamic";
import {useWorkspaceSession} from "../lib/chat/use-workspace-session";
import {useWorkspaceView} from "../lib/chat/use-workspace-view";
import {composerActions} from "../lib/chat/workspace-composer";
import {createImageTool, useImagePreviews} from "../lib/chat/workspace-image";
import {createWorkspaceStream} from "../lib/chat/workspace-stream";
import {handleStreamFailure} from "../lib/chat/workspace-errors";
import {useChatDisplay, useVisibleChats} from "../lib/chat/use-workspace-projection";
import {recordChatUsage} from "../lib/chat/usage-counters";
import {memoryCommand,temporaryMemory,temporaryMemoryKey} from "../lib/workspace/memory-lifecycle";
import {addMemoryRecord} from "../lib/workspace/memory-records";
import {initializeCanvasVersions, canvasHasUnsavedChanges, starterCanvas} from "../lib/workspace/canvas-versions";
import {writeCanvasDraft} from "../lib/workspace/canvas-draft";
import {normalizeChatSpendingPreference} from "../lib/core/chat-spending";
import {ChatSpendingDialog} from "../components/ChatSpendingDialog";
import {imageCreationPrompt} from "../lib/chat/tool-intent";
import {canRestoreAttachmentDraft, needsAttachmentReupload} from "../lib/chat/attachment-draft";
import {canContinue, CONTINUATION_PROMPT} from "../lib/chat/completion-state";
import {useCallback, useEffect, useMemo, useRef, useState} from "react";
import {useRouter} from "next/navigation";
import {ChatProjectTools, ChatFileDropOverlay} from "../components/ChatWorkspaceTools";
import {BUILTIN_GEMS, CanvasDoc, Chat, MemoryCategory, Message, UploadAttachment} from "../types/nexus";
import {buildEnhancedPrompt, detectMemoryCandidates, newChat, uid} from "../lib/nexus-utils";
import {titleForTurn, titleFrom} from "../lib/chat/chat-title";
import {buildChatRequest, type ChatSendOptions} from "../lib/chat/chat-request";
import {useInterfaceLanguage} from "../components/InterfaceLanguage";
import {useWorkDraftHandoff} from "../lib/chat/use-composer-drafts";
import {spokenReply} from "../lib/core/speech";
import {withoutInlineWebCitations} from "../lib/core/inline-web-citations";
import {serializeChatMarkdown, serializeAccountBackup, backupFilename, downloadChatFile} from "../lib/chat/chat-export";
import {copyMessageText} from "../lib/chat/clipboard";
import {Sidebar} from "../components/Sidebar";
import {TopBar} from "../components/TopBar";
import {MessageList} from "../components/MessageList";
import {prepareOutgoingTurn} from "../lib/chat/stream-message-state";
import {useTurnRecovery, type ServerTurn} from "../lib/chat/use-turn-recovery";
import {RecoveryUnavailable} from "../lib/chat/recovery";
import {decodeTurnSnapshot, followChatTurn, turnMessage, validTurnId, validTurnChatId, type TurnSnapshot} from "../lib/chat/resumable-turn";
import {storeChatDrafts} from "../lib/chat/use-chat-history";
import {useFileInput} from "../lib/chat/use-file-input";
import {deleteCloudChats} from "../lib/chat/cloud-delete";
import {Composer} from "../components/Composer";
import {LiveVoiceModal} from "../components/LiveVoiceModal";
import {NexusSplash} from "../components/NexusBrand";
import {NexusMobileNav} from "../components/NexusMobileNav";
import {StudentWorkspaceNav} from "../components/StudentWorkspaceNav";
import type {WorkspaceArea} from "../lib/workspace/student-workspace";
import {conversationArea, chooseAreaChat, persistConversationArea} from "../lib/chat/conversation-area";
const CanvasPanel=dynamic(()=>import("../components/CanvasPanel").then(m=>m.CanvasPanel),{ssr:false});
const GemModal=dynamic(()=>import("../components/GemModal").then(m=>m.GemModal),{ssr:false});
const SettingsModal=dynamic(()=>import("../components/SettingsModal").then(m=>m.SettingsModal),{ssr:false});


function speakReply(content:string, sourceCount?:number) {
  if (!("speechSynthesis" in window)) return;
  const text=sourceCount===undefined?content:spokenReply(withoutInlineWebCitations(content,sourceCount));
  if (!text) return;
  window.speechSynthesis.cancel();
  const utterance=new SpeechSynthesisUtterance(text);
  utterance.lang="tr-TR";
  window.speechSynthesis.speak(utterance);
}

export default function ChatWorkspace() {
  const router = useRouter();
  const {t}=useInterfaceLanguage();
  const [area,setArea]=useState<WorkspaceArea>("chat");
  const areaSelection=useRef<Record<WorkspaceArea,string>>({chat:"",work:""});
  const forwardWorkDraft=useRef<{id:string;text:string}|null>(null);
  useEffect(()=>{if(new URLSearchParams(window.location.search).get("mode")==="work")setArea("work")},[]);
  const [busy, setBusy] = useState(false);
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null);

  const [projectFilter, setProjectFilter] = useState("");

  const [files, setFiles] = useState<UploadAttachment[]>([]);
  const attachmentTargetRef=useRef({account:"",chat:""});
  const attachmentEpochRef=useRef(0);
  const [notice, setNotice] = useState("");
  const [recovery,setRecovery]=useState<{account:string;chat:string;epoch:number;assistantId:string}|null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const serverTurnRef=useRef<ServerTurn|null>(null);
  const [reconnect,setReconnect]=useState(false);
  const [recoveryAttempt,setRecoveryAttempt]=useState(0);
  const [turnReady,setTurnReady]=useState(false);
  const previews = useImagePreviews();
  const {imagePreviews, releasePreviews} = previews;
  const session = useWorkspaceSession(busy, setNotice, () => {
    abortRef.current?.abort();
    attachmentEpochRef.current++;
    attachmentTargetRef.current={account:"",chat:""};
    setFiles([]);
    setSearch("");
    setSearchTarget(undefined);
    releasePreviews();
    areaSelection.current={chat:"",work:""};
    forwardWorkDraft.current=null;
  });
  const {
    supabase, userId, email, loading, syncStatus, history, dictation, textareaRef,
    prefs, setPrefs, prefsLoaded, showSpendingChoice, setShowSpendingChoice, savedSpendingChoice,
    provider, configured, adminAccountId, planStatus, models, modelsError, refreshModels,
    imageStudioAccountId, imageHistoryAccountId, imageReservation, projects,
    canvasCloudAccountId, canvasAccountRef, canvasDoc, setCanvasDoc, canvasSaveFailed, setCanvasSaveFailed,
  } = session;
  const {
    sidebarOpen, setSidebarOpen, mobileMenu, setMobileMenu, search, setSearch, findOpen, setFindOpen,
    searchTarget, setSearchTarget, archiveView, setArchiveView, showSettings, setShowSettings,
    settingsTab, setSettingsTab, isDragging, setIsDragging, modelPickerOpen, setModelPickerOpen,
    liveVoiceOpen, setLiveVoiceOpen, gemModalState, setGemModalState, appearance,
  } = useWorkspaceView(loading, prefs);
  const {composer, chats, setChats, activeId, setActiveId, markDirty, updateChat, patchMessages,
    deleteChat, importChatBackup, removedIds, dirtyChatIdsRef, chatWrites, pendingChatDrafts,
    adoptServerChat, currentWriteVersion} = history;
  const {input, setInput, editingMessageId, setText} = composer;
  const {isRecording, toggleDictate, cancelDictation} = dictation;
  const activeChat = useMemo(()=>chats.find(c=>c.id===activeId&&conversationArea(c)===area)||null,[chats,activeId,area]);
  const displayChat=useChatDisplay(activeChat,imagePreviews,userId,imageHistoryAccountId);
  useEffect(()=>{
    if(loading||!userId)return;
    if(activeChat){areaSelection.current[area]=activeChat.id;return;}
    const chosen=chooseAreaChat(chats,area,areaSelection.current[area]);
    if(chosen){setActiveId(chosen.id);return;}
    const fresh=newChat(undefined,area);markDirty(fresh.id);setChats(prev=>[fresh,...prev]);setActiveId(fresh.id);
  },[loading,userId,area,activeChat,chats,markDirty,setChats,setActiveId]);
  useEffect(()=>{
    cancelDictation();
    forwardWorkDraft.current=null;
    setFindOpen(false);
    const target={account:userId??"",chat:activeId};
    if(target.account!==attachmentTargetRef.current.account||target.chat!==attachmentTargetRef.current.chat){
      attachmentEpochRef.current++;
      attachmentTargetRef.current=target;
      setFiles([]);
    }
  },[userId,activeId,cancelDictation]);
  const allGems = useMemo(() => [...BUILTIN_GEMS, ...(prefs.gems || [])], [prefs.gems]);
  const activeGem = useMemo(
    () => allGems.find((g) => g.id === activeChat?.gemId),
    [allGems, activeChat?.gemId]
  );

  const visibleChats=useVisibleChats(chats,area,archiveView,search,projectFilter);

  const approvedMemory = useMemo(
    () => prefs.memoryItems.filter((m) => m.approved),
    [prefs.memoryItems]
  );
  const desiredModelId = prefs.model;
  const [extraAccount,setExtraAccount]=useState("");
  const effectiveModelId = models.some(m=>m.id===desiredModelId&&m.available!==false&&(m.free===true || (planStatus?.accountId===userId && planStatus?.plan==="pro"))) ? desiredModelId : "auto";
  const selectedModel = models.find((m) => m.id === effectiveModelId);
  const canUseExtra = Boolean(userId && planStatus?.accountId===userId && planStatus.hasExtraCredits && selectedModel && !selectedModel.free);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 190)}px`;
  }, [input]);

  const cancelServerTurn=useTurnRecovery({loading,userId,chats,recoveryAttempt,canvasAccountRef,abortRef,serverTurnRef,
    areaSelection,setArea,setActiveId,setBusy,setStreamingMessageId,setTurnReady,setReconnect,
    setNotice,adoptServerChat});

  const createChat = useCallback(
    (gemId?: string) => {
      const c = newChat(gemId,area);
      markDirty(c.id);
      setChats((prev) => [c, ...prev]);
      attachmentEpochRef.current++;
      attachmentTargetRef.current={account:canvasAccountRef.current,chat:c.id};
      setActiveId(c.id);
      setFiles([]);
      setArchiveView(false);
      setSearch("");
      if (window.innerWidth <= 820) {
        setMobileMenu(false);
      }
      return c;
    },
    [markDirty,area,setActiveId,setChats]
  );

  useWorkDraftHandoff(userId,!loading&&area==="work"?activeChat?.id:undefined,
    !!composer.entries?.has(activeId),createChat,setText);

  function addMemory(text: string, category: MemoryCategory, approved = true) {
    const candidate={id:uid(),text,category,createdAt:Date.now(),approved};
    setPrefs(p=>{
      const memoryItems=addMemoryRecord(p.memoryItems,candidate);
      return memoryItems===p.memoryItems?p:{...p,memoryItems};
    });
  }

  function recordUsage(model:string,promptTokens:number,completionTokens:number) {
    const today = new Date().toISOString().slice(0, 10);
    setPrefs(p=>recordChatUsage(p,model,promptTokens,completionTokens,today));
  }

  const {fileRef,handleFiles,attachmentReadRef}=useFileInput({userId,activeChat,busy,files,models,
    effectiveModelId,attachmentTargetRef,attachmentEpochRef,canvasAccountRef,removedIds,setNotice,setFiles,onAttached:()=>composer.setNeedsFiles(true)});

  function changeArea(next:WorkspaceArea){
    if(next===area||busy||abortRef.current||attachmentReadRef.current)return;
    if(files.length){setNotice("Dosyalar Çalışma moduna ait. Önce dosyaları kaldır veya isteğini tamamla.");return;}
    if(editingMessageId){setNotice("Mod değiştirmeden önce mesaj düzenlemesini tamamla veya iptal et.");return;}
    areaSelection.current[area]=activeChat?.id??"";
    const pending=forwardWorkDraft.current;
    forwardWorkDraft.current=null;
    setArchiveView(false);setSearch("");setRecovery(null);
    const target=chooseAreaChat(chats,next,areaSelection.current[next])??newChat(undefined,next);
    if(!chats.includes(target)){markDirty(target.id);setChats(prev=>[target,...prev]);}
    if(next==="work"&&pending?.id===activeId&&pending.text===input)composer.transfer(target.id,input);
    setActiveId(target.id);
    attachmentEpochRef.current++;
    cancelDictation();setLiveVoiceOpen(false);setArea(next);setIsDragging(false);setNotice("");
    if(next==="chat"){setProjectFilter("");}
    const url=new URL(window.location.href);if(next==="work")url.searchParams.set("mode","work");else url.searchParams.delete("mode");window.history.replaceState(window.history.state,"",url.pathname+url.search+url.hash);
  }

  function stopGeneration() {
    if(serverTurnRef.current){void cancelServerTurn(serverTurnRef.current);return;}
    if (abortRef.current) {
      abortRef.current.abort();
    } else {
      setBusy(false);
      setStreamingMessageId(null);
    }
  }

  const generateChatImage = createImageTool({
    session, previews, activeChat, busy, files, abortRef, setBusy, setStreamingMessageId, setNotice,
  });

  async function send(
    text?: string,
    opts?: ChatSendOptions
  ): Promise<string> {
    if(attachmentReadRef.current){setNotice("Dosya hazırlanıyor.");return "";}
    if(!turnReady){setNotice("Önce sunucu yanıt durumu doğrulanıyor.");return "";}
    const rawContent = (text ?? input).trim();
    if ((!rawContent && !files.length && !opts?.regenerateFrom) || busy || abortRef.current || !activeChat || opts?.signal?.aborted) return "";

    const targetChatId = activeChat.id;
    const privateTurn=temporaryMemory(temporaryMemoryKey(userId,targetChatId));
    if(!opts&&!files.length&&memoryCommand(rawContent)){setSettingsTab("memory");setShowSettings(true);return "";}
    const fromComposer=text===undefined&&!opts?.regenerateFrom&&!opts?.liveVoice;
    if(!fromComposer&&!opts?.liveVoice&&(files.length||editingMessageId)){
      setNotice("Önce dosya ekleme veya mesaj düzenleme işlemini tamamla.");return "";
    }
    // Only a fresh, explicit typed creation request can invoke the paid image tool.
    // Never create an image from an assistant reply, a regeneration, voice or an attachment.
    const imagePrompt=imageCreationPrompt(rawContent);
    const semanticImageRouting=area==="work"&&text===undefined&&!files.length&&!editingMessageId&&opts?.editIndex===undefined&&!opts?.liveVoice&&!opts?.quickRefine&&!opts?.regenerateFrom&&!opts?.continuationModel;
    if(area==="chat"&&(files.length||imagePrompt)&&!opts?.liveVoice){forwardWorkDraft.current={id:activeId,text:input};setNotice("Dosya analizi ve görsel üretimi için Çalışma moduna geç.");return "";}
    if(area==="work"&&imagePrompt&&!files.length&&text===undefined&&!opts?.liveVoice&&!opts?.quickRefine&&!opts?.regenerateFrom&&!opts?.continuationModel){
      if(opts?.editIndex!==undefined||editingMessageId){
        setNotice("Yeni görsel oluşturmak için dosyaları kaldır ve mesaj düzenlemesini bitir.");return "";
      }
      await generateChatImage(imagePrompt,rawContent);return "";
    }

    if(!prefsLoaded){setNotice("Ayarlar yüklenmeden mesaj gönderilemez.");return "";}
    const spendingChoice=normalizeChatSpendingPreference(prefs.chatSpendingPreference);
    if(!spendingChoice){setShowSpendingChoice(true);return "";}
    const requestModel=opts?.continuationModel||effectiveModelId;
    const requestModelInfo=models.find(m=>m.id===requestModel);
    if(spendingChoice==="account_budget"&&requestModel!=="auto"&&requestModelInfo?.free!==true&&
      (savedSpendingChoice?.accountId!==userId||savedSpendingChoice.choice!==spendingChoice)){
      setNotice("Harcama tercihi henüz buluta kaydedilmedi. Ayarlar kaydedildikten sonra gönder veya 0,40 dolar sınırını seç.");return "";
    }
    if(!opts?.liveVoice&&needsAttachmentReupload(opts?.regenerateFrom,opts?.editIndex===undefined?undefined:activeChat.messages[opts.editIndex],files.length)){
      setNotice("Önceki dosyanın içeriği bu istekte mevcut değil. Görseli veya dosyayı yeniden ekleyip gönder.");return "";
    }
    const selectedFiles = opts?.liveVoice ? [] : [...files];
    const sentAttachmentTarget={account:userId,chat:targetChatId,epoch:attachmentEpochRef.current};
    const restoreAttachments=()=>{
      if(!selectedFiles.length||!canRestoreAttachmentDraft(sentAttachmentTarget,{...attachmentTargetRef.current,epoch:attachmentEpochRef.current},canvasAccountRef.current,removedIds.current.has(targetChatId)))return;
      setFiles(current=>current.length?current:selectedFiles);
      composer.setNeedsFiles(true);
      composer.restoreRejected(input);
      setNotice("Dosyalar bu sohbetin taslağına geri eklendi. Modeli değiştirip tekrar gönderebilirsin.");
    };
    const meta = selectedFiles.map(({ name, type, size }) => ({ name, type, size }));
    const prepared=prepareOutgoingTurn({history:activeChat.messages,regenerateFrom:opts?.regenerateFrom,editIndex:opts?.editIndex,rawContent,attachments:meta,uid,now:Date.now});
    const userText=prepared.userText;
    // An unconfirmed old local placeholder must not become a second pending server turn.
    const outgoing=prepared.outgoing.map(m=>m.pendingTurn?{...m,pendingTurn:undefined,completionStatus:"interrupted" as const}:m);

    if (!privateTurn && !opts?.regenerateFrom && prefs.cloudMemory!==true && prefs.memoryMode === "hybrid" && !activeChat.projectId) {
      const candidates = detectMemoryCandidates(userText, prefs.autoMemoryExtract);
      for (const c of candidates) {
        addMemory(c.text, c.category, false);
      }
    }

    const assistantId = uid();
    const initialAssistant: Message = {
      id: assistantId,
      role: "assistant",
      content: "",
      reasoning: "",
      createdAt: Date.now(),
    };

    const durable=!opts?.liveVoice&&!selectedFiles.length&&!activeChat.localReason&&validTurnId(assistantId)&&validTurnChatId(targetChatId)&&outgoing.length<500&&outgoing.at(-1)?.role==="user";
    if(durable){initialAssistant.serverTurnId=assistantId;initialAssistant.pendingTurn=true;setChats(prev=>prev.map(c=>c.id===targetChatId?{...c,messages:[...outgoing,initialAssistant],updatedAt:Date.now()}:c));}
    else patchMessages(targetChatId, [...outgoing, initialAssistant]);
    // Live is a separate input surface; leave the unsent text and attachments intact.
    if(fromComposer){cancelDictation();composer.consume();setFiles([]);}
    setBusy(true);
    setStreamingMessageId(assistantId);
    setNotice("");

    const controller = new AbortController();
    abortRef.current = controller;
    const serverTurn=durable?{id:assistantId,account:userId,chatId:targetChatId,accepted:false,stopRequested:false,cancelling:false}:null;
    if(serverTurn)serverTurnRef.current=serverTurn;
    const cancelVoiceRequest = () => controller.abort();
    opts?.signal?.addEventListener("abort", cancelVoiceRequest, { once: true });

    const stream = createWorkspaceStream({
      targetChatId, assistantId, userText, requestModel, controller, opts, history,
      setNotice, recordUsage, restoreAttachments,
    });
    const {state, batcher} = stream;

    try {
      const requestBody=buildChatRequest({activeChat,prefs:privateTurn?{...prefs,memoryMode:"off",historyRecall:false,cloudMemory:false,openaiMemory:false,projectResearch:false}:prefs,outgoing,approvedMemory,area,userId,requestModel,requestModelInfo,spendingChoice,planStatus,extraAccount,activeGem,semanticImageRouting,selectedFiles,opts});
      if(serverTurn){
        // Let any earlier history write settle before the atomic server claim.
        await chatWrites.current;
        if(controller.signal.aborted||canvasAccountRef.current!==userId)return "";
        const expected=currentWriteVersion(activeChat);
        const pending={id:targetChatId,title:titleForTurn(activeChat.title,userText),
          messages:persistConversationArea([...outgoing,initialAssistant],area),projectId:area==="work"?activeChat.projectId:undefined,pinned:activeChat.pinned,archived:activeChat.archived};
        let initial:TurnSnapshot|undefined;
        let rejected=false;
        try{
          const start=await fetch("/api/chat/turns",{method:"POST",headers:{"Content-Type":"application/json"},signal:AbortSignal.any([controller.signal,AbortSignal.timeout(18000)]),body:JSON.stringify({id:assistantId,chat:pending,request:requestBody,expected})});
          const body=await start.json().catch(()=>null);
          if(start.ok)initial=decodeTurnSnapshot(body,userId);
          else if(start.status>=400&&start.status<500){rejected=true;throw Error(typeof body?.error==="string"?body.error:"Yanıt sunucuda başlatılamadı.");}
        }catch(e){if(rejected||controller.signal.aborted)throw e;setNotice("Sunucu kaydı kontrol ediliyor; istek yeniden gönderilmiyor.");}
        const final=await followChatTurn({account:userId,id:assistantId,signal:controller.signal,initial,observe:s=>{
          serverTurn.accepted=true;
          if(s.chat)adoptServerChat(s.chat,assistantId,userId);
          if(serverTurn.stopRequested&&s.job?.status==="running"&&!serverTurn.cancelling)void cancelServerTurn(serverTurn);
        },onConnectionLost:()=>setNotice("Bağlantı kesildi; sunucudaki yanıt yeniden kontrol ediliyor.")});
        if(final.chat)adoptServerChat(final.chat,assistantId,userId);
        const message=turnMessage(final);
        if(final.job?.status==="image"&&semanticImageRouting&&!serverTurn.stopRequested&&!controller.signal.aborted){
          serverTurnRef.current=null;await generateChatImage(rawContent,rawContent,{targetChatId,assistantId,controller});return "";
        }
        if(message?.metrics)recordUsage(message.modelId||requestModel||"default",message.metrics.promptTokens,message.metrics.completionTokens);
        if(message?.turnNotice)setNotice(message.turnNotice);
        else if(final.job?.status==="cancelled")setNotice("Yanıt durduruldu.");
        else if(final.job?.status==="completed")setNotice("");
        else setNotice("Yanıt sunucuda kaydedildi; tamamlanma durumunu kontrol et.");
        if(message?.content&&prefs.voiceResponses&&!serverTurn.stopRequested)speakReply(message.content,message.webSources?.length??0);
        return message?.content||"";
      }
      const res=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},signal:controller.signal,body:JSON.stringify(requestBody)});

      // A server decision carries no generated text or tool arguments. Reuse
      // the exact fresh user input and existing turn/controller, never a model
      // supplied prompt, and keep all original image authorization checks.
      if(res.status===204&&res.headers.get("X-Nexus-Tool-Intent")==="image"&&res.headers.get("X-Nexus-Tool-Dispatch")==="client_image"){
        batcher.cancel();
        if(!semanticImageRouting||controller.signal.aborted||abortRef.current!==controller)throw Error("Geçersiz görsel yönlendirmesi.");
        await generateChatImage(rawContent,rawContent,{targetChatId,assistantId,controller});
        return "";
      }
      await stream.consume(res);

      if (prefs.voiceResponses && !opts?.liveVoice) speakReply(state.content,state.webSources.length);

      return opts?.liveVoice&&state.completionStatus==="interrupted"?"":state.content;
    } catch (error) {
      if(serverTurn){
        if(!controller.signal.aborted&&canvasAccountRef.current===userId){
          if(error instanceof RecoveryUnavailable){setTurnReady(false);setReconnect(true);}
          else if(!serverTurn.accepted){
            // No confirmed claim: restore the previous conversation and keep the prompt for a deliberate retry.
            const version=currentWriteVersion(activeChat);
            setChats(prev=>prev.map(c=>c.id===targetChatId?{...activeChat,cloudVersion:version}:c));
            if(fromComposer)composer.restoreRejected(input);
            pendingChatDrafts.current.delete(targetChatId);storeChatDrafts(userId,pendingChatDrafts.current);
          }
          setNotice(error instanceof Error?error.message:"Yanıt durumu doğrulanamadı.");
        }
        return "";
      }
      handleStreamFailure({
        error, aborted: controller.signal.aborted, targetChatId, assistantId, stream,
        updateChat, restoreAttachments, setNotice,
        offerRecovery() {
          if (canRestoreAttachmentDraft(sentAttachmentTarget,
            {...attachmentTargetRef.current, epoch:attachmentEpochRef.current},
            canvasAccountRef.current, removedIds.current.has(targetChatId))) {
            setRecovery({...sentAttachmentTarget, assistantId});
          }
        },
      });
      return "";
    } finally {
      opts?.signal?.removeEventListener("abort", cancelVoiceRequest);
      batcher.cancel();
      if(abortRef.current===controller){abortRef.current=null;serverTurnRef.current=null;setBusy(false);setStreamingMessageId(null);}
      if(!durable)markDirty(targetChatId);
    }
  }

  const changeCanvas=useCallback((doc:CanvasDoc|null)=>{
    if(!userId||canvasAccountRef.current!==userId)return false;
    setCanvasDoc(doc);
    let saved=false;
    try{saved=writeCanvasDraft(window.sessionStorage,userId,doc);}catch{/* storage unavailable */}
    if(!saved)setNotice("Canvas sekme kaydı güncellenemedi. Son düzenlemeleri kaybetmemek için dosyayı indir.");
    setCanvasSaveFailed(Boolean(doc&&!saved));
    return saved;
  },[userId]);
  const confirmCanvasReplacement=useCallback(()=>!canvasDoc||(!canvasHasUnsavedChanges(canvasDoc)&&(canvasDoc.versions?.length??0)<=1)||window.confirm("Canvas düzenlemeleri ve oturum içi sürümleri kapanacak. Devam edilsin mi?"),[canvasDoc]);
  const openMessageCanvas=useCallback((doc:CanvasDoc)=>{if(confirmCanvasReplacement())changeCanvas(initializeCanvasVersions(doc,uid()));},[confirmCanvasReplacement,changeCanvas]);

  const {submitComposer, recoverTurn} = composerActions({
    composer, area, activeChat, userId, activeId, busy, files, abortRef, attachmentReadRef,
    forwardWorkDraft, textareaRef, recovery, router, setNotice, setModelPickerOpen,
    confirmCanvasReplacement, send,
  });

  const brandHome = useMemo(() => Boolean(activeChat && !activeGem && !busy &&
    activeChat.messages.every(m=>m.id==="intro")), [activeChat, activeGem, busy]);
  const favoriteModelIds = useMemo(() => Array.isArray(prefs.favoriteModelIds)
    ? prefs.favoriteModelIds.filter(id=>typeof id==="string").slice(0,100) : [], [prefs.favoriteModelIds]);
  // Typing a draft must not rebuild the model picker or its callbacks.
  const header = useMemo(() => (
    <TopBar
      dropdownOpen={modelPickerOpen} setDropdownOpen={setModelPickerOpen}
      chatTitle={activeChat?.title || "NEXUS"}
      findOpen={findOpen}
      onToggleFind={activeChat&&!brandHome?()=>setFindOpen(value=>!value):undefined}
      search={search}
      onSearchChange={(value)=>{setSearch(value);setSidebarOpen(true);}}
      activeGem={activeGem}
      provider={provider}
      selectedModelId={effectiveModelId}
      models={models}
      onRefreshModels={refreshModels}
      modelsError={modelsError}
      hasPro={planStatus?.accountId === userId && planStatus?.plan === "pro"}
      favoriteModelIds={favoriteModelIds}
      onToggleFavorite={(id)=>setPrefs(p=>{const ids=Array.isArray(p.favoriteModelIds)?p.favoriteModelIds.filter(x=>typeof x==="string"):[];return {...p,favoriteModelIds:ids.includes(id)?ids.filter(x=>x!==id):[id,...ids].slice(0,100)}})}
      onSelectModel={(modelId) => setPrefs((p) => ({ ...p, model: modelId }))}
      theme={prefs.theme}
      onToggleTheme={() =>
        setPrefs((p) => ({ ...p, theme: p.theme === "dark" ? "light" : "dark" }))
      }
      showCanvas={area==="work"}
      canvasOpen={area==="work"&&Boolean(canvasDoc)}
      onToggleCanvas={() => {
        if(canvasDoc){if(confirmCanvasReplacement())changeCanvas(null);return;}
        changeCanvas(starterCanvas(uid()));
      }}
      onExportChat={language=>{if(activeChat)downloadChatFile(serializeChatMarkdown(activeChat.messages,language),"text/markdown;charset=utf-8","nexus-sohbet.md");}}
      onMenuToggle={() => {
        if (window.innerWidth <= 820) setMobileMenu((v) => !v);
        else setSidebarOpen((v) => !v);
      }}
    />
  ), [modelPickerOpen, setModelPickerOpen, activeChat, findOpen, brandHome, setFindOpen,
    search, setSearch, setSidebarOpen, activeGem, provider, effectiveModelId, models, refreshModels,
    modelsError, planStatus, userId, favoriteModelIds, prefs.theme, setPrefs, area, canvasDoc,
    confirmCanvasReplacement, changeCanvas, setMobileMenu]);

  if (loading || !userId) {
    return <NexusSplash />;
  }

  const verifiedAdmin=Boolean(userId&&adminAccountId===userId);
  const starter=(p:string)=>{
    if(!input.trim()||window.confirm(t("Mevcut taslak bu örnekle değiştirilsin mi?")))setInput(p);
    textareaRef.current?.focus();
  };
  return (
    <main
      className={`nexus-app ${sidebarOpen ? "sidebar-visible" : "sidebar-hidden"} ${
        area==="work"&&canvasDoc ? "canvas-active" : ""
      }`}
      data-area={area}
      data-accent={appearance.accent}
      data-density={appearance.density}
      data-motion={appearance.motion}
      onDragOver={(e) => {
        e.preventDefault();
        if(area==="work")setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        if(area==="work")void handleFiles(e.dataTransfer.files);else setNotice("Dosya eklemek için Çalışma moduna geç.");
      }}
    >
      <ChatFileDropOverlay visible={area==="work"&&isDragging}/>

      <Sidebar
        area={area}
        mobileMenu={mobileMenu}
        isAdmin={verifiedAdmin}
        onCloseMobile={() => setMobileMenu(false)}
        onCollapseSidebar={() => {
          setSidebarOpen(false);
          setMobileMenu(false);
        }}
        onCreateChat={createChat}
        search={search}
        onSearchChange={setSearch}
        archiveView={archiveView}
        onToggleArchiveView={() => setArchiveView((v) => !v)}
        visibleChats={visibleChats}
        draftIds={composer.entries}
        activeId={activeId}
        onSelectChat={(id,messageId) => {
          if(!chats.some(c=>c.id===id&&conversationArea(c)===area))return;
          setFindOpen(false);
          setSearchTarget(messageId ? {chatId:id,messageId} : undefined);
          if(id!==activeId){attachmentEpochRef.current++;attachmentTargetRef.current={account:userId,chat:id};setFiles([]);}
          setActiveId(id);
          if (window.innerWidth <= 820) setMobileMenu(false);
        }}
        onMoveChat={(chat)=>{
          if(busy||abortRef.current||attachmentReadRef.current||files.length||editingMessageId)return;
          const next=conversationArea(chat)==="chat"?"work":"chat";
          if(!window.confirm(next==="work"?"Bu konuşmanın tamamı Çalışma geçmişine taşınsın mı?":"Bu konuşmanın tamamı Sohbet geçmişine taşınsın mı?"))return;
          updateChat(chat.id,c=>({...c,area:next,messages:persistConversationArea(c.messages,next),projectId:next==="chat"?undefined:c.projectId,updatedAt:Date.now()}));
          if(activeId===chat.id){setRecovery(null);setActiveId("");}
        }}
        onRenameChat={(chat) => {
          if(serverTurnRef.current?.chatId===chat.id)return;
          const name = window.prompt("Sohbet adını yaz:", chat.title);
          if (name?.trim()) updateChat(chat.id, (c) => ({ ...c, title: name.trim().slice(0, 100) }));
        }}
        onToggleChatFlag={(id, key) => {
          if(serverTurnRef.current?.chatId===id)return;
          updateChat(id, (c) => ({ ...c, [key]: !c[key], updatedAt: Date.now() }));
        }}
        onDeleteChat={(id) => {
          const chat=chats.find(c=>c.id===id);
          if(!chat||removedIds.current.has(id))return;
          if(serverTurnRef.current?.chatId===id||chat.messages.some(m=>m.id===streamingMessageId)){setNotice("Önce devam eden yanıtı durdur.");return;}
          if (!window.confirm("Bu sohbet silinsin mi?")) return;
          deleteChat(chat,()=>releasePreviews(id));
          if(activeId!==id)return;
          attachmentEpochRef.current++;
          attachmentTargetRef.current={account:userId,chat:""};
          setFiles([]);
          const visible = visibleChats.find(({chat}) => !removedIds.current.has(chat.id))?.chat;
          if(visible){setActiveId(visible.id);return;}
          setArchiveView(false);
          setSearch("");
          const next=chooseAreaChat(chats.filter(c=>!removedIds.current.has(c.id)&&(!projectFilter||c.projectId===projectFilter)),area);
          if(next){setActiveId(next.id);return;}
          const fresh = newChat(undefined,area);
          fresh.projectId = projectFilter || undefined;
          setChats(current=>[fresh,...current]);
          setActiveId(fresh.id);
        }}
        gems={allGems}
        activeGemId={activeChat?.gemId}
        onOpenGemModal={(gem) => setGemModalState({ open: true, gem })}
        syncStatus={syncStatus}
        approvedMemoryCount={approvedMemory.length}
        onOpenSettings={(t) => {
          setSettingsTab(t);
          setShowSettings(true);
          setMobileMenu(false);
        }}
        email={email}
        accountPlan={planStatus?.accountId===userId ? planStatus.plan : null}
        onLogout={async () => {
          stopGeneration();
          await supabase.auth.signOut();
          router.replace("/login");
          router.refresh();
        }}
      />

      <div className="workspace-split" inert={mobileMenu}>
        <section className={`main-area${brandHome&&!(area==="work"&&canvasDoc)?" brand-home nexus-gold-atmosphere":""}`}>
          {header}

          <StudentWorkspaceNav area={area} onAreaChange={changeArea} disabled={busy||attachmentReadRef.current}/>
          {area==="work"&&Boolean(projectFilter||activeChat?.projectId)&&<ChatProjectTools projects={projects} filter={projectFilter} activeProjectId={activeChat?.projectId}
            hasActiveChat={Boolean(activeChat)} busy={busy} onFilter={setProjectFilter}
            onAssign={projectId=>{if(activeChat)updateChat(activeChat.id,c=>({...c,projectId:projectId||undefined,updatedAt:Date.now()}));}}/>}
          {recovery && activeChat && recovery.account===userId && recovery.chat===activeChat.id &&
            recovery.epoch===attachmentEpochRef.current && recovery.assistantId===activeChat.messages.at(-1)?.id && (
            <div role="group" aria-label="Ücretsiz model seçenekleri">
              <button disabled={busy} onClick={()=>recoverTurn(false)}>Auto ile yeniden dene</button>
              <button disabled={busy} onClick={()=>recoverTurn(true)}>Manuel model seç</button>
            </div>
          )}
          <MessageList
            area={area}
            searchTarget={searchTarget}
            onCloseFind={findOpen?()=>setFindOpen(false):undefined}
            imageEnabled={Boolean(area==="work"&&userId&&imageStudioAccountId===userId)}
            activeChat={displayChat}
            activeGem={activeGem}
            email={email}
            busy={busy}
            streamingMessageId={streamingMessageId}
            endRef={endRef}
            onSelectStarterPrompt={starter}
            onTriggerFileUpload={() => {if(area==="work")fileRef.current?.click()}}
            onCopyText={(t) => {
              void copyMessageText(t,navigator.clipboard).then(copied=>setNotice(copied?"Panoya kopyalandı.":"Kopyalanamadı. Metni seçerek elle kopyalayabilirsin."));
            }}
            onEditMessage={(m) => {
              if (!activeChat) return;
              composer.startEdit(m);
              textareaRef.current?.focus();
            }}
            onSpeakText={text=>speakReply(text)}
            onRegenerate={() => {
              if (!activeChat || busy) return;
              const idx = activeChat.messages.map((m) => m.role).lastIndexOf("user");
              if (idx >= 0) void send(undefined, { regenerateFrom: activeChat.messages.slice(0, idx + 1) });
            }}
            onContinue={(message)=>{
              if(busy||abortRef.current||!canContinue(message.completionStatus,message.modelId,message.content)||activeChat?.messages.at(-1)?.id!==message.id)return;
              if(input.trim()||files.length||editingMessageId){setNotice("Devam etmeden önce mevcut taslağı gönder veya temizle.");return;}
              const original=models.find(m=>m.id===message.modelId&&m.available!==false&&(m.free===true||(planStatus?.accountId===userId&&planStatus?.plan==="pro")));
              if(!original){setNotice("Önceki model şu anda erişilebilir değil; otomatik olarak başka modele geçilmedi.");return;}
              void send(CONTINUATION_PROMPT,{quickRefine:true,continuationModel:original.id});
            }}
            onQuickRefine={(inst) => void send(inst,{quickRefine:true})}
            onForkMessage={(message) => {
              if(!activeChat || busy)return;
              const index=activeChat.messages.findIndex(m=>m.id===message.id);
              if(index<0)return;
              const fork:Chat={...newChat(activeChat.gemId,area),title:titleFrom("Dal: "+activeChat.title),projectId:activeChat.projectId,messages:activeChat.messages.slice(0,index+1).map(m=>({...m,id:uid()})),updatedAt:Date.now()};
              attachmentEpochRef.current++;attachmentTargetRef.current={account:userId,chat:fork.id};markDirty(fork.id);setChats(prev=>[fork,...prev]);setActiveId(fork.id);setFiles([]);setArchiveView(false);setNotice("Sohbetin bağımsız bir dalı oluşturuldu.");
            }}
            onFeedback={(message,vote)=>{
              if(!activeChat||busy)return;
              updateChat(activeChat.id,c=>({...c,updatedAt:Date.now(),messages:c.messages.map(m=>m.id===message.id?{...m,feedback:m.feedback===vote?undefined:vote}:m)}));
            }}
            onOpenCanvas={openMessageCanvas}
          />

          {reconnect&&!busy&&<div role="status" style={{padding:8,textAlign:"center"}}>
            Yanıt durumu doğrulanamadı.{" "}
            <button type="button" onClick={()=>{setNotice("");setReconnect(false);setRecoveryAttempt(n=>n+1);}}>
              Yeniden bağlan
            </button>
          </div>}
          <Composer
            area={area}
            input={input}
            onInputChange={setInput}
            onSubmit={submitComposer}
            imageEnabled={Boolean(area==="work"&&userId&&imageStudioAccountId===userId)}
            imageReservation={imageReservation}
            onStop={stopGeneration}
            busy={busy}
            notice={notice}
            onClearNotice={() => setNotice("")}
            editingMessageId={editingMessageId}
            onCancelEdit={composer.cancelEdit}
            draftFailed={composer.failed}
            missingFiles={composer.needsFiles&&!files.length}
            onDismissMissingFiles={()=>composer.setNeedsFiles(false)}
            files={files}
            onRemoveFile={idx=>{if(files.length===1)composer.setNeedsFiles(false);setFiles(prev=>prev.filter((_,j)=>j!==idx));}}
            onFilesSelected={(list) => {if(area==="work")void handleFiles(list);else setNotice("Dosya eklemek için Çalışma moduna geç.")}}
            fileRef={fileRef}
            textareaRef={textareaRef}
            isRecording={isRecording}
            onToggleDictate={toggleDictate}
            deepThinking={prefs.thinkingMode === "deep"}
            onToggleDeepThinking={() => setPrefs((p) => ({
              ...p,
              thinkingMode: p.thinkingMode === "deep" ? "balanced" : "deep",
            }))}
            onOpenLiveVoice={() => { if(area!=="chat"||!prefsLoaded)return;if(!normalizeChatSpendingPreference(prefs.chatSpendingPreference)){setShowSpendingChoice(true);return;}cancelDictation(); setLiveVoiceOpen(true); }}
            onEnhancePrompt={() => setInput(buildEnhancedPrompt(input))}
            modelLabel={effectiveModelId}
            extraCredit={canUseExtra ? {checked:extraAccount===userId,onChange:(checked:boolean)=>setExtraAccount(checked?userId:"")} : undefined}
          />
          <NexusMobileNav historyOpen={mobileMenu} busy={busy} onHistory={()=>setMobileMenu(v=>!v)} onNew={()=>{setSearch("");setMobileMenu(false);createChat();}} onAccount={()=>{setMobileMenu(false);setSettingsTab("account");setShowSettings(true);}}/>
        </section>


        {area==="work"&&canvasDoc && (
          <CanvasPanel
            key={userId}
            cloudAccountId={userId&&canvasCloudAccountId===userId?userId:undefined}
            doc={canvasDoc}
            tabSaveFailed={canvasSaveFailed}
            onChange={changeCanvas}
            onClose={() => {if(confirmCanvasReplacement())changeCanvas(null);}}
            onAskNexusRefine={(prompt) => void send(prompt)}
            onNotify={(msg) => setNotice(msg)}
          />
        )}
      </div>

      <LiveVoiceModal
        open={liveVoiceOpen}
        onClose={() => setLiveVoiceOpen(false)}
        onSendVoiceMessage={(transcript, voiceLanguage, signal, onVoiceProgress) => send(transcript, { liveVoice: true, voiceLanguage, signal, onVoiceProgress })}
      />

      {gemModalState.open && !loading && prefsLoaded && userId && (
        <GemModal
          key={userId}
          accountId={userId}
          semanticEmbeddings={prefs.semanticEmbeddings===true}
          gem={gemModalState.gem}
          onSave={(gem) => {
            setPrefs((p) => {
              const exists = p.gems.some((g) => g.id === gem.id);
              return {
                ...p,
                gems: exists ? p.gems.map((g) => (g.id === gem.id ? gem : g)) : [gem, ...p.gems],
              };
            });
            createChat(gem.id);
          }}
          onDelete={(id) => {
            void fetch(`/api/gems/docs?gemId=${encodeURIComponent(id)}`, { method: "DELETE" });
            setPrefs((p) => ({ ...p, gems: p.gems.filter((g) => g.id !== id) }));
          }}
          onClose={() => setGemModalState({ open: false })}
        />
      )}

      {showSpendingChoice && !loading && prefsLoaded && userId && !normalizeChatSpendingPreference(prefs.chatSpendingPreference) && (
        <ChatSpendingDialog key={userId} onChoose={choice=>{
          setPrefs(p=>({...p,chatSpendingPreference:choice}));
          setShowSpendingChoice(false);
          setNotice("Harcama tercihin kaydediliyor. Taslağın korunuyor; göndermek için tekrar Gönder'e bas.");
        }}/>
      )}
      {showSettings && !loading && prefsLoaded && userId && (
        <SettingsModal
          accountId={userId} memoryKey={temporaryMemoryKey(userId,activeId)}
          isAdmin={Boolean(userId && adminAccountId === userId)}
          accountPlan={planStatus?.accountId===userId ? planStatus.plan : null}
          tab={settingsTab}
          onChangeTab={setSettingsTab}
          onClose={() => setShowSettings(false)}
          prefs={prefs}
          onUpdatePrefs={setPrefs}
          models={models}
          modelsError={modelsError}
          provider={provider}
          configured={configured}
          chatsCount={chats.length}
          email={email}
          onExportAll={()=>downloadChatFile(serializeAccountBackup(userId,chats,prefs),"application/json",backupFilename)}
          onImportBackup={importChatBackup}
          onClearAllChats={async () => {
            if(busy||serverTurnRef.current){setNotice("Önce devam eden yanıtı durdur.");return;}
            if (!window.confirm("Tüm sohbetler silinsin mi?")) return;
            chats.forEach(c => removedIds.current.add(c.id));
            const drafts = pendingChatDrafts.current;
            pendingChatDrafts.current = new Map();
            storeChatDrafts(userId, pendingChatDrafts.current);
            await chatWrites.current;
            if(canvasAccountRef.current!==userId)return;
            const deleted=await deleteCloudChats(supabase,userId,{kind:"all"});
            if(canvasAccountRef.current!==userId)return;
            if(!deleted){
              chats.forEach(c=>removedIds.current.delete(c.id));
              for (const [id,draft] of drafts){
                pendingChatDrafts.current.set(id,draft);
                if(!draft.localReason)dirtyChatIdsRef.current.add(id);
              }
              storeChatDrafts(userId, pendingChatDrafts.current);
              setNotice("Sohbetler silinemedi.");
              return;
            }
            releasePreviews();
            attachmentEpochRef.current++;attachmentTargetRef.current={account:userId,chat:""};
            setArchiveView(false); setProjectFilter(""); setSearch(""); composer.clearAll(); setFiles([]);
            areaSelection.current={chat:"",work:""};forwardWorkDraft.current=null;
            const fresh = newChat(undefined,area);
            markDirty(fresh.id);
            setChats([fresh]);
            setActiveId(fresh.id);
          }}
          onLogout={async () => {
            await supabase.auth.signOut();
            router.replace("/login");
          }}
          onAddMemory={addMemory}
        />
      )}
    </main>
  );
}
