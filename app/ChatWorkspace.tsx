"use client";
import {usePreferenceSync} from "../lib/chat/use-preference-sync";
import {addMemoryRecord} from "../lib/workspace/memory-records";
import {imageAssetId,imageAssetUrl} from "../lib/providers/image-assets";
import {initializeCanvasVersions,canvasHasUnsavedChanges} from "../lib/workspace/canvas-versions";
import {readCanvasDraft,writeCanvasDraft} from "../lib/workspace/canvas-draft";
import {normalizeAppearance} from "../lib/core/appearance";
import {normalizeChatSpendingPreference,type ChatSpendingPreference} from "../lib/core/chat-spending";
import {ChatSpendingDialog} from "../components/ChatSpendingDialog";
import {hydrateAccountPrefs,normalizeAccountStatus,normalizeAccountModels,preferenceStorageKey,type AccountPlan} from "../lib/core/account-bootstrap";
import {imageErrorMessage} from "../lib/providers/image-errors";
import {imageCreationPrompt} from "../lib/chat/tool-intent";
import {canRestoreAttachmentDraft,needsAttachmentReupload} from "../lib/chat/attachment-draft";
import {chatImageSize} from "../lib/chat/image-prompt";

import {canContinue,CONTINUATION_PROMPT} from "../lib/chat/completion-state";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import {ChatProjectTools,ChatFileDropOverlay} from "../components/ChatWorkspaceTools";
import { createClient } from "../utils/supabase/client";
import {
  BUILTIN_GEMS,
  CanvasDoc,
  Chat,
  DEFAULT_PREFS,
  EMPTY_USAGE_STATS,
  Gem,
  MemoryCategory,
  Message,
  ModelInfo,
  Prefs,
  UploadAttachment,
} from "../types/nexus";
import {
  buildEnhancedPrompt,
  detectMemoryCandidates,
  newChat,
  titleFrom,
  uid,
} from "../lib/nexus-utils";
import type {VoiceLanguage} from "../lib/core/speech";
import {useDictation} from "../lib/chat/use-dictation";
import {withoutInlineWebCitations} from "../lib/core/inline-web-citations";
import {serializeChatMarkdown,serializeAccountBackup,downloadChatFile} from "../lib/chat/chat-export";
import {copyMessageText} from "../lib/chat/clipboard";
import { Sidebar } from "../components/Sidebar";
import { TopBar } from "../components/TopBar";
import { MessageList } from "../components/MessageList";
import {createStreamBatcher} from "../lib/core/stream-batcher";
import {AutoUnavailableError,newChatResponseState,consumeChatResponse} from "../lib/chat/response-transport";
import {prepareOutgoingTurn,streamMessagePatch,wireChatMessages} from "../lib/chat/stream-message-state";
import {decodeTurnSnapshot,fetchTurn,followChatTurn,pauseTurnPoll,turnMessage,validTurnId,validTurnChatId,type TurnSnapshot} from "../lib/chat/resumable-turn";
import {watchAccount} from "../lib/chat/account-session";
import {useChatHistory,storeChatDrafts} from "../lib/chat/use-chat-history";
import {useFileInput} from "../lib/chat/use-file-input";
import {deleteCloudChats} from "../lib/chat/cloud-delete";
import { Composer } from "../components/Composer";

import { LiveVoiceModal } from "../components/LiveVoiceModal";
import { NexusSplash } from "../components/NexusBrand";
import {NexusMobileNav} from "../components/NexusMobileNav";
import {StudentWorkspaceNav} from "../components/StudentWorkspaceNav";
import type {WorkspaceArea} from "../lib/workspace/student-workspace";
import {conversationArea,chooseAreaChat,persistConversationArea} from "../lib/chat/conversation-area";
import {routeWorkRequest,encodeWorkHandoff,decodeWorkHandoff,WORK_REQUEST_KEY} from "../lib/workspace/work-intent";

const CanvasPanel=dynamic(()=>import("../components/CanvasPanel").then(m=>m.CanvasPanel),{ssr:false});
const GemModal=dynamic(()=>import("../components/GemModal").then(m=>m.GemModal),{ssr:false});
const SettingsModal=dynamic(()=>import("../components/SettingsModal").then(m=>m.SettingsModal),{ssr:false});


export default function ChatWorkspace() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [userId, setUserId] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [syncStatus, setSyncStatus] = useState("Bağlanıyor");

  const [input, setInput] = useState("");
  const [area,setArea]=useState<WorkspaceArea>("chat");
  const areaSelection=useRef<Record<WorkspaceArea,string>>({chat:"",work:""});
  const areaDrafts=useRef<Record<WorkspaceArea,string>>({chat:"",work:""});
  const forwardWorkDraft=useRef(false);
  useEffect(()=>{if(new URLSearchParams(window.location.search).get("mode")==="work")setArea("work")},[]);
  const [busy, setBusy] = useState(false);
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenu, setMobileMenu] = useState(false);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 821px)");
    const closeDrawer = () => { if (desktop.matches) setMobileMenu(false); };
    desktop.addEventListener("change", closeDrawer);
    return () => desktop.removeEventListener("change", closeDrawer);
  }, []);
  const [search, setSearch] = useState("");
  const [archiveView, setArchiveView] = useState(false);

  const [showSettings, setShowSettings] = useState(false);
  const [settingsTab, setSettingsTab] = useState<
    "general" | "gems" | "memory" | "analytics" | "account" | "system"
  >("general");

  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const initialPrefs = useRef<{account:string; value:Prefs} | null>(null);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [showSpendingChoice,setShowSpendingChoice]=useState(false);
  const [savedSpendingChoice,setSavedSpendingChoice]=useState<{accountId:string;choice:ChatSpendingPreference}|null>(null);

  const [models, setModels] = useState<ModelInfo[]>([]);
  const [modelsError, setModelsError] = useState("");
  const [provider, setProvider] = useState("AI SAĞLAYICISI");
  const [configured, setConfigured] = useState(false);
  const [adminAccountId, setAdminAccountId] = useState("");
  const [imageStudioAccountId,setImageStudioAccountId]=useState("");
  const [imageHistoryAccountId,setImageHistoryAccountId]=useState("");
  const [canvasCloudAccountId,setCanvasCloudAccountId]=useState("");
  const [imageReservation,setImageReservation]=useState("$0.25");
  const imagePreviewsRef=useRef<{accountId:string;chatId:string;messageId:string;url:string}[]>([]);
  const [imagePreviews,setImagePreviews]=useState<typeof imagePreviewsRef.current>([]);
  useEffect(()=>()=>{for(const preview of imagePreviewsRef.current)URL.revokeObjectURL(preview.url);imagePreviewsRef.current=[];},[]);
  const [planStatus, setPlanStatus] = useState<AccountPlan|null>(null);
  const [projects, setProjects] = useState<{id:string;name:string}[]>([]);
  const [projectFilter, setProjectFilter] = useState("");

  const [files, setFiles] = useState<UploadAttachment[]>([]);
  const attachmentTargetRef=useRef({account:"",chat:""});
  const attachmentEpochRef=useRef(0);
  const [isDragging, setIsDragging] = useState(false);
  const [notice, setNotice] = useState("");
  const [recovery,setRecovery]=useState<{account:string;chat:string;epoch:number;assistantId:string}|null>(null);
  const [modelPickerOpen,setModelPickerOpen]=useState(false);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [liveVoiceOpen, setLiveVoiceOpen] = useState(false);

  const [canvasDoc, setCanvasDoc] = useState<CanvasDoc | null>(null);
  const canvasAccountRef=useRef("");
  const [gemModalState, setGemModalState] = useState<{ open: boolean; gem?: Gem }>({
    open: false,
  });

  const importRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const serverTurnRef=useRef<{id:string;account:string;chatId:string;accepted:boolean;stopRequested:boolean;cancelling:boolean}|null>(null);
  const [turnReady,setTurnReady]=useState(false);
  const {isRecording,toggleDictate,cancelDictation}=useDictation({input,onInput:setInput,onNotice:setNotice,textareaRef});
  const {chats,setChats,activeId,setActiveId,markDirty,updateChat,patchMessages,restoreHistory,
    removedIds,dirtyChatIdsRef,chatWrites,pendingChatDrafts,adoptServerChat,currentWriteVersion}=useChatHistory({
      supabase,userId,loading,busy,canvasAccountRef,setNotice,setSyncStatus
    });

  const activeChat = useMemo(()=>chats.find(c=>c.id===activeId&&conversationArea(c)===area)||null,[chats,activeId,area]);
  const activeChatId=activeChat?.id;
  // Preserve first-match precedence and scope previews to the current account and chat.
  const previewByMessage=useMemo(()=>{
    const index=new Map<string,(typeof imagePreviews)[number]>();
    for(const preview of imagePreviews){
      if(preview.accountId===userId&&preview.chatId===activeChatId&&!index.has(preview.messageId))index.set(preview.messageId,preview);
    }
    return index;
  },[imagePreviews,userId,activeChatId]);
  const displayChat=useMemo(()=>{
    if(!activeChat)return null;
    if(!previewByMessage.size&&(!userId||imageHistoryAccountId!==userId))return activeChat;
    let changed=false;
    const messages=activeChat.messages.map(m=>{
      const preview=previewByMessage.get(m.id);
      const assetUrl=userId&&imageHistoryAccountId===userId&&m.role==="assistant"?imageAssetUrl(m.imageAssetId):undefined;
      const url=preview?.url??assetUrl;
      if(!url||url===m.imageUrl)return m;
      changed=true;
      return preview?{...m,imageUrl:preview.url}:{...m,imageUrl:assetUrl};
    });
    return changed?{...activeChat,messages}:activeChat;
  },[activeChat,previewByMessage,userId,imageHistoryAccountId]);
  useEffect(()=>{
    if(loading||!userId)return;
    if(activeChat){areaSelection.current[area]=activeChat.id;return;}
    const chosen=chooseAreaChat(chats,area,areaSelection.current[area]);
    if(chosen){setActiveId(chosen.id);return;}
    const fresh=newChat(undefined,area);markDirty(fresh.id);setChats(prev=>[fresh,...prev]);setActiveId(fresh.id);
  },[loading,userId,area,activeChat,chats,markDirty,setChats,setActiveId]);
  useEffect(()=>{
    const target={account:userId??"",chat:activeId};
    if(target.account!==attachmentTargetRef.current.account||target.chat!==attachmentTargetRef.current.chat){
      attachmentEpochRef.current++;
      attachmentTargetRef.current=target;
      setFiles([]);
    }
  },[userId,activeId]);
  const allGems = useMemo(() => [...BUILTIN_GEMS, ...(prefs.gems || [])], [prefs.gems]);
  const activeGem = useMemo(
    () => allGems.find((g) => g.id === activeChat?.gemId),
    [allGems, activeChat?.gemId]
  );

  const visibleChats = useMemo(
    () => {
      const needle=search.toLocaleLowerCase("tr-TR");
      return chats
        .filter(
          (c) =>
            conversationArea(c)===area && Boolean(c.archived) === archiveView && (!projectFilter || c.projectId === projectFilter) &&
            (!needle || c.title.toLocaleLowerCase("tr-TR").includes(needle))
        )
        .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.updatedAt - a.updatedAt);
    },
    [chats, area, archiveView, search, projectFilter]
  );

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
    document.documentElement.dataset.theme = prefs.theme;
  }, [prefs.theme]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 190)}px`;
  }, [input]);

  useEffect(()=>watchAccount(supabase,{
    onReset(hasSession){
      abortRef.current?.abort();
      cancelDictation();
      setLoading(true);
      attachmentEpochRef.current++;
      attachmentTargetRef.current={account:"",chat:""};
      setFiles([]);
      setUserId("");
      setSavedSpendingChoice(null);
      setShowSpendingChoice(false);
      setImageHistoryAccountId("");
      setCanvasCloudAccountId("");
      for(const preview of imagePreviewsRef.current)URL.revokeObjectURL(preview.url);
      imagePreviewsRef.current=[];setImagePreviews([]);
      setChats([]);areaSelection.current={chat:"",work:""};areaDrafts.current={chat:"",work:""};forwardWorkDraft.current=false;setInput("");
      const canvasAccount=canvasAccountRef.current;
      canvasAccountRef.current="";
      try{if(canvasAccount)writeCanvasDraft(window.sessionStorage,canvasAccount,null);}catch{/* storage unavailable */}
      setCanvasDoc(null);
      window.location.replace(hasSession ? "/" : "/login");
    },
    onAnonymous(){router.replace("/login");setLoading(false);},
    onFailure(){setLoading(false);},
    onUser(user){
      const id=user.id;
      canvasAccountRef.current=id;
      try{setCanvasDoc(readCanvasDraft(window.sessionStorage,id));}catch{/* storage unavailable */}
      setUserId(id);
      setEmail(user.email || "");
      setSyncStatus("Bulut verileri yükleniyor");
    },
    async onReady(id,{cloudChatResult,projectResult,cloudPrefsResult,statusResponse,modelResponse},signal){
      restoreHistory(id,cloudChatResult);
      let savedPrefs: any = {};
      try {
        savedPrefs = JSON.parse(localStorage.getItem(preferenceStorageKey(id)) || "{}");
      } catch {
        savedPrefs = {};
      }

      if(!projectResult.error)setProjects(projectResult.data||[]);

      const hydrated=hydrateAccountPrefs(cloudPrefsResult.data?.prefs,savedPrefs);
      // Keep a read-only mount from overwriting a newer remote edit or an unreadable row.
      initialPrefs.current=cloudPrefsResult.data || cloudPrefsResult.error ? {account:id,value:hydrated} : null;
      setPrefs(hydrated);
      const savedChoice=normalizeChatSpendingPreference(cloudPrefsResult.data?.prefs?.chatSpendingPreference);
      setSavedSpendingChoice(savedChoice?{accountId:id,choice:savedChoice}:null);
      setPrefsLoaded(true);

      if (statusResponse?.ok) {
        const s = await statusResponse.json();
        if (signal.aborted) return;
        const status=normalizeAccountStatus(s,id);
        setProvider(status.provider);
        setConfigured(status.configured);
        setAdminAccountId(status.adminAccountId);
        setImageStudioAccountId(status.imageStudioAccountId);
        setImageHistoryAccountId(status.imageHistoryAccountId);
        setCanvasCloudAccountId(status.canvasCloudAccountId);
        setImageReservation(status.imageReservation);
        setPlanStatus(status.plan);
        if(!hydrated.model&&status.model)setPrefs(p=>({...p,model:status.model}));
      }
      if (modelResponse?.ok) {
        const m = await modelResponse.json();
        if (signal.aborted) return;
        const catalog=normalizeAccountModels(m,id);
        if(catalog.matches||catalog.foreign)setPlanStatus(catalog.plan);
        setModels(catalog.models);
        setModelsError(catalog.note);
      } else if (modelResponse) {
        const m = await modelResponse.json().catch(() => ({}));
        if (signal.aborted) return;
        setModelsError(m.error || "Model listesi alınamadı.");
      }
      setLoading(false);
    }
  }),[router,supabase,cancelDictation,restoreHistory,setChats]);

  usePreferenceSync({prefs, userId, loading, prefsLoaded, supabase, initialPrefs, setSavedSpendingChoice, setSyncStatus});
  useEffect(()=>{if(loading||!userId)return;try{const raw=sessionStorage.getItem(WORK_REQUEST_KEY);if(!raw)return;const handoff=decodeWorkHandoff(raw,userId);sessionStorage.removeItem(WORK_REQUEST_KEY);if(handoff?.tool==="chat"){setArea("work");setInput(handoff.request)}}catch{/* Storage unavailable. */}},[loading,userId]);

  // Recover only the existing server turn. A reload never submits another model request.
  useEffect(()=>{
    if(loading||!userId){setTurnReady(false);return;}
    const controller=new AbortController();
    let ownsTurn=false;
    async function recover(){
      let snapshot:TurnSnapshot|undefined;
      while(!controller.signal.aborted){
        try{snapshot=await fetchTurn(userId,controller.signal);break;}
        catch{if(controller.signal.aborted)return;setNotice("Sunucu yanıt durumu kontrol ediliyor. Mevcut istek tekrar gönderilmiyor.");await pauseTurnPoll(controller.signal,2500).catch(()=>{});}
      }
      if(controller.signal.aborted||canvasAccountRef.current!==userId)return;
      if(!snapshot||!snapshot.job){if(chats.some(c=>c.messages.some(m=>m.pendingTurn)))setNotice("Önceki isteğin sunucu kaydı bulunamadı. Otomatik olarak yeniden gönderilmedi.");setTurnReady(true);return;}
      const initial=snapshot,job=snapshot.job;
      if(job.status!=="running"){
        if(initial.chat){
          const local=chats.find(c=>c.id===job.chat_id);
          if(local?.messages.some(m=>m.id===job.id&&m.pendingTurn===true))adoptServerChat(initial.chat,job.id,userId);
        }
        setTurnReady(true);return;
      }
      if(abortRef.current)return;
      ownsTurn=true;
      const turn={id:job.id,account:userId,chatId:job.chat_id,accepted:true,stopRequested:false,cancelling:false};
      serverTurnRef.current=turn;abortRef.current=controller;setBusy(true);setStreamingMessageId(job.id);setTurnReady(true);
      if(initial.chat){
        adoptServerChat(initial.chat,job.id,userId);
        const next=conversationArea({messages:Array.isArray(initial.chat.messages)?initial.chat.messages:[],projectId:initial.chat.project_id??undefined});
        areaSelection.current[next]=job.chat_id;setArea(next);setActiveId(job.chat_id);
        const url=new URL(window.location.href);if(next==="work")url.searchParams.set("mode","work");else url.searchParams.delete("mode");window.history.replaceState(window.history.state,"",url.pathname+url.search+url.hash);
      }
      setNotice("Devam eden yanıt yeniden bağlandı.");
      try{
        const final=await followChatTurn({account:userId,id:job.id,signal:controller.signal,initial,observe:s=>{if(s.chat)adoptServerChat(s.chat,job.id,userId);},onConnectionLost:()=>setNotice("Bağlantı kesildi; sunucu yanıtı tekrar kontrol ediliyor.")});
        if(!controller.signal.aborted&&canvasAccountRef.current===userId){if(final.chat)adoptServerChat(final.chat,job.id,userId);setNotice(turnMessage(final)?.turnNotice|| (final.job?.status==="completed"?"Yanıt geri yüklendi.":final.job?.status==="cancelled"?"Yanıt durduruldu.":"Sunucuda kaydedilen yanıt geri yüklendi."));}
      }catch(e){if(!controller.signal.aborted)setNotice(e instanceof Error?e.message:"Yanıt durumuna ulaşılamadı.");}
      finally{if(abortRef.current===controller){abortRef.current=null;serverTurnRef.current=null;setBusy(false);setStreamingMessageId(null);}}
    }
    void recover().catch(()=>{if(!controller.signal.aborted)setNotice("Yanıt durumuna ulaşılamadı.");});
    return()=>{controller.abort();if(ownsTurn&&abortRef.current===controller){abortRef.current=null;serverTurnRef.current=null;}};
    // Recovery is scoped to account initialization, never to individual chat renders.
  },[loading,userId,adoptServerChat,setActiveId]);

  async function cancelServerTurn(turn:NonNullable<typeof serverTurnRef.current>){
    turn.stopRequested=true;if(!turn.accepted||turn.cancelling)return;
    turn.cancelling=true;
    try{
      const r=await fetch("/api/chat/turns",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"cancel",id:turn.id}),signal:AbortSignal.timeout(12000)});
      if(!r.ok)throw Error();
      const snapshot=decodeTurnSnapshot(await r.json(),turn.account);
      if(snapshot.job?.id===turn.id&&snapshot.chat)adoptServerChat(snapshot.chat,turn.id,turn.account);
      setNotice("Durdurma isteği işlendi.");
    }catch{setNotice("Durdurma doğrulanamadı. Yanıt durumu yeniden kontrol ediliyor.");}
    finally{turn.cancelling=false;}
  }

  const createChat = useCallback(
    (gemId?: string) => {
      const c = newChat(gemId,area);
      markDirty(c.id);
      setChats((prev) => [c, ...prev]);
      attachmentEpochRef.current++;
      attachmentTargetRef.current={account:canvasAccountRef.current,chat:c.id};
      setActiveId(c.id);
      setInput("");
      setFiles([]);
      setEditingMessageId(null);
      setArchiveView(false);
      if (window.innerWidth <= 820) {
        setMobileMenu(false);
      }
    },
    [markDirty,area]
  );


  function addMemory(text: string, category: MemoryCategory, approved = true) {
    const candidate={id:uid(),text,category,createdAt:Date.now(),approved};
    setPrefs(p=>{
      const memoryItems=addMemoryRecord(p.memoryItems,candidate);
      return memoryItems===p.memoryItems?p:{...p,memoryItems};
    });
  }

  function recordUsage(model: string, promptTokens: number, completionTokens: number) {
    const today = new Date().toISOString().slice(0, 10);
    setPrefs((p) => {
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
    });
  }

  const {fileRef,handleFiles,attachmentReadRef}=useFileInput({userId,activeChat,busy,files,models,
    effectiveModelId,attachmentTargetRef,attachmentEpochRef,canvasAccountRef,removedIds,setNotice,setFiles});

  function changeArea(next:WorkspaceArea){
    if(next===area||busy||abortRef.current||attachmentReadRef.current)return;
    if(files.length){setNotice("Dosyalar Çalışma moduna ait. Önce dosyaları kaldır veya isteğini tamamla.");return;}
    if(editingMessageId){setNotice("Mod değiştirmeden önce mesaj düzenlemesini tamamla veya iptal et.");return;}
    areaSelection.current[area]=activeChat?.id??"";
    const transfer=next==="work"&&forwardWorkDraft.current&&!areaDrafts.current.work.trim();
    areaDrafts.current[area]=transfer?"":input;
    const nextInput=transfer?input:areaDrafts.current[next];forwardWorkDraft.current=false;
    setInput(nextInput);setEditingMessageId(null);setArchiveView(false);setSearch("");setRecovery(null);
    const target=chooseAreaChat(chats,next,areaSelection.current[next]);
    if(target)setActiveId(target.id);else{const fresh=newChat(undefined,next);markDirty(fresh.id);setChats(prev=>[fresh,...prev]);setActiveId(fresh.id);}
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

  async function send(
    text?: string,
    opts?: { regenerateFrom?: Message[]; editIndex?: number; liveVoice?: boolean; voiceLanguage?: VoiceLanguage; signal?: AbortSignal; onVoiceProgress?:(text:string)=>void; quickRefine?: boolean; continuationModel?:string }
  ): Promise<string> {
    if(attachmentReadRef.current){setNotice("Dosya hazırlanıyor.");return "";}
    if(!turnReady){setNotice("Önce sunucu yanıt durumu doğrulanıyor.");return "";}
    const rawContent = (text ?? input).trim();
    if ((!rawContent && !files.length && !opts?.regenerateFrom) || busy || abortRef.current || !activeChat || opts?.signal?.aborted) return "";

    const targetChatId = activeChat.id;
    // Only a fresh, explicit typed creation request can invoke the paid image tool.
    // Never create an image from an assistant reply, a regeneration, voice or an attachment.
    const imagePrompt=imageCreationPrompt(rawContent);
    const semanticImageRouting=area==="work"&&text===undefined&&!files.length&&!editingMessageId&&opts?.editIndex===undefined&&!opts?.liveVoice&&!opts?.quickRefine&&!opts?.regenerateFrom&&!opts?.continuationModel;
    if(area==="chat"&&(files.length||imagePrompt)&&!opts?.liveVoice){forwardWorkDraft.current=true;setNotice("Dosya analizi ve görsel üretimi için Çalışma moduna geç.");return "";}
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
      setInput(current=>current.trim()?current:rawContent);
      setNotice("Dosyalar bu sohbetin taslağına geri eklendi. Modeli değiştirip tekrar gönderebilirsin.");
    };
    const meta = selectedFiles.map(({ name, type, size }) => ({ name, type, size }));
    const prepared=prepareOutgoingTurn({history:activeChat.messages,regenerateFrom:opts?.regenerateFrom,editIndex:opts?.editIndex,rawContent,attachments:meta,uid,now:Date.now});
    const userText=prepared.userText;
    // An unconfirmed old local placeholder must not become a second pending server turn.
    const outgoing=prepared.outgoing.map(m=>m.pendingTurn?{...m,pendingTurn:undefined,completionStatus:"interrupted" as const}:m);

    if (!opts?.regenerateFrom && prefs.cloudMemory!==true && prefs.memoryMode === "hybrid" && !activeChat.projectId) {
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
    if(!opts?.liveVoice){setInput("");setFiles([]);setEditingMessageId(null);}
    setBusy(true);
    setStreamingMessageId(assistantId);
    setNotice("");

    const controller = new AbortController();
    abortRef.current = controller;
    const serverTurn=durable?{id:assistantId,account:userId,chatId:targetChatId,accepted:false,stopRequested:false,cancelling:false}:null;
    if(serverTurn)serverTurnRef.current=serverTurn;
    const cancelVoiceRequest = () => controller.abort();
    opts?.signal?.addEventListener("abort", cancelVoiceRequest, { once: true });

    const state=newChatResponseState();
    const batcher=createStreamBatcher(()=>{
      // Snapshot before enqueueing React state; never read mutable stream variables inside an updater.
      const patch=streamMessagePatch(state);
      const updatedAt=Date.now();
      setChats(prev=>prev.map(c=>c.id!==targetChatId?c:{...c,updatedAt,messages:c.messages.map(m=>m.id===assistantId?{...m,...patch}:m)}));
    });

    try {
      const supportsTemp =
        !requestModelInfo?.supportedParameters?.length ||
        requestModelInfo.supportedParameters.includes("temperature");

      const requestBody={
          stream: true,
          semanticImageRouting,
          messages:wireChatMessages(outgoing),
          memory: prefs.cloudMemory!==true && prefs.memoryMode !== "off" && !activeChat.projectId ? approvedMemory.map((m) => `• [${m.category}] ${m.text}`).join("\n") : "",
          projectId: area==="work"?activeChat.projectId:undefined,
          chatId: activeChat.id,
          model: requestModel || undefined,
          useExtra: Boolean(requestModelInfo&&!requestModelInfo.free&&planStatus?.accountId===userId&&planStatus.hasExtraCredits&&extraAccount===userId),
          modelSupportsVision:
            requestModelInfo?.vision === true,
          modelSupportsTemperature: supportsTemp,
          preferences: {
            chatSpendingPreference:spendingChoice,
            thinkingMode: prefs.thinkingMode,
            style: prefs.style,
            tone: prefs.tone,
            temperature: prefs.temperature,
            memoryMode: prefs.memoryMode,
            cloudMemory: prefs.cloudMemory===true,
            cloudMemoryAccountId: userId,
            openaiMemory: prefs.openaiMemory===true,
            historyRecall: prefs.historyRecall === true,
            workspaceArea:area,
            smartContext: prefs.smartContext !== false,
            semanticEmbeddings: prefs.semanticEmbeddings===true,
            systemPrompt: prefs.systemPrompt,
            gemId: activeGem?.id || "",
            gemInstruction: activeGem?.instruction || "",
            webSearch: false, // Server detects explicit research intent; no persistent composer toggle.
             webAccess: area==="work"&&prefs.webAccess!==false,
             skipResponseCache: Boolean(opts?.regenerateFrom || opts?.quickRefine),
            codeExecution: false,
            liveVoice: opts?.liveVoice === true,
            voiceLanguage: opts?.liveVoice ? opts.voiceLanguage : undefined,
          },
          attachments: selectedFiles,
      };
      if(serverTurn){
        // Let any earlier history write settle before the atomic server claim.
        await chatWrites.current;
        if(controller.signal.aborted||canvasAccountRef.current!==userId)return "";
        const expected=currentWriteVersion(activeChat);
        const pending={id:targetChatId,title:["Yeni sohbet","Yeni çalışma"].includes(activeChat.title)?titleFrom(userText):activeChat.title,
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
        if(message?.content&&prefs.voiceResponses&&"speechSynthesis" in window&&!serverTurn.stopRequested){
          window.speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(withoutInlineWebCitations(message.content,message.webSources?.length??0));utterance.lang="tr-TR";window.speechSynthesis.speak(utterance);
        }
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
      if(state.completionStatus==="interrupted"&&state.content.trim())setNotice("Yanıt kesildi. Alınan bölüm korundu.");
      batcher.cancel(); // final update carries every received chunk and metadata
      if (!state.content.trim()) {
        if(state.completionStatus==="interrupted")restoreAttachments();
        state.content = "Yanıt alınamadı. Modeli değiştirip tekrar dene.";
      }

      updateChat(targetChatId, (c) => ({
        ...c,
        title: c.title === "Yeni sohbet" ? titleFrom(userText) : c.title,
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

      if (prefs.voiceResponses && !opts?.liveVoice && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(withoutInlineWebCitations(state.content,state.webSources.length));
        utterance.lang = "tr-TR";
        window.speechSynthesis.speak(utterance);
      }

      return opts?.liveVoice&&state.completionStatus==="interrupted"?"":state.content;
    } catch (error: any) {
      if(serverTurn){
        if(!controller.signal.aborted&&canvasAccountRef.current===userId){
          if(!serverTurn.accepted){
            // No confirmed claim: restore the previous conversation and keep the prompt for a deliberate retry.
            const version=currentWriteVersion(activeChat);
            setChats(prev=>prev.map(c=>c.id===targetChatId?{...activeChat,cloudVersion:version}:c));
            setInput(current=>current.trim()?current:rawContent);
            pendingChatDrafts.current.delete(targetChatId);storeChatDrafts(userId,pendingChatDrafts.current);
          }
          setNotice(error instanceof Error?error.message:"Yanıt durumu doğrulanamadı.");
        }
        return "";
      }
      if (controller.signal.aborted || error?.name === "AbortError") {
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
        if(error instanceof AutoUnavailableError && !state.content && canRestoreAttachmentDraft(sentAttachmentTarget,{...attachmentTargetRef.current,epoch:attachmentEpochRef.current},canvasAccountRef.current,removedIds.current.has(targetChatId))){
          setRecovery({...sentAttachmentTarget,assistantId});
        }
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
      return "";
    } finally {
      opts?.signal?.removeEventListener("abort", cancelVoiceRequest);
      batcher.cancel();
      if(abortRef.current===controller){abortRef.current=null;serverTurnRef.current=null;setBusy(false);setStreamingMessageId(null);}
      if(!durable)markDirty(targetChatId);
    }
  }

  async function generateChatImage(prompt:string,userText:string,existing?:{targetChatId:string;assistantId:string;controller:AbortController}){
    if(!userId||!activeChat||(!existing&&(busy||abortRef.current)))return;
    if(existing&&(existing.controller.signal.aborted||abortRef.current!==existing.controller||canvasAccountRef.current!==userId||removedIds.current.has(existing.targetChatId)))return;
    const refuse=(message:string)=>{
      if(existing)updateChat(existing.targetChatId,c=>({...c,updatedAt:Date.now(),messages:c.messages.map(m=>m.id===existing.assistantId?{...m,content:message}:m)}));
      else setNotice(message);
    };
    if(!prefsLoaded){refuse("Ayarlar yüklenmeden görsel oluşturulamaz.");return;}
    if(imageStudioAccountId!==userId){refuse("Bu hesapta görsel oluşturma erişimi etkin değil.");return;}
    if(!prompt.trim())return;
    if(prompt.length>800){refuse("Görsel açıklaması en fazla 800 karakter olabilir.");return;}
    if(files.length||editingMessageId){refuse("Yeni görsel oluşturmak için dosyaları kaldır ve mesaj düzenlemesini bitir.");return;}
    const targetChatId=existing?.targetChatId??activeChat.id,accountId=userId,assistantId=existing?.assistantId??uid();
    const controller=existing?.controller??new AbortController();
    abortRef.current=controller;
    setBusy(true);setStreamingMessageId(assistantId);setNotice("");
    if(existing)updateChat(targetChatId,c=>({...c,messages:c.messages.map(m=>m.id===assistantId?{...m,content:"Görsel oluşturuluyor…"}:m)}));
    else{
      setInput("");
      patchMessages(targetChatId,[...activeChat.messages,
        {id:uid(),role:"user",content:userText,createdAt:Date.now()},
        {id:assistantId,role:"assistant",content:"Görsel oluşturuluyor…",createdAt:Date.now()}]);
    }
    function finish(content:string,assetId?:string){
      updateChat(targetChatId,c=>({...c,title:c.title==="Yeni sohbet"?titleFrom(prompt):c.title,updatedAt:Date.now(),
        messages:c.messages.map(m=>m.id===assistantId?{...m,content,imageAssetId:assetId}:m)}));
    }
    try{
      const response=await fetch("/api/image/generate",{method:"POST",headers:{"Content-Type":"application/json","X-Nexus-Persist-Image":"true","X-Nexus-Image-Account":accountId},
        body:JSON.stringify({prompt,size:chatImageSize(prompt)}),cache:"no-store",signal:controller.signal});
      if(!response.ok){
        const body=await response.json().catch(()=>null);
        const code=body?.error;
        const message=imageErrorMessage(code,response.status);
        if(!controller.signal.aborted)finish(message);
        return;
      }
      if(response.headers.get("content-type")!=="image/jpeg")throw Error("invalid_response");
      const blob=await response.blob();
      if(!blob.size||blob.size>7*1024*1024)throw Error("invalid_response");
      if(controller.signal.aborted||removedIds.current.has(targetChatId))return;
      const url=URL.createObjectURL(blob);
      const next=[...imagePreviewsRef.current,{accountId,chatId:targetChatId,messageId:assistantId,url}];
      while(next.length>6){const old=next.shift();if(old)URL.revokeObjectURL(old.url);}
      imagePreviewsRef.current=next;setImagePreviews(next);
      const assetId=imageAssetId(response.headers.get("X-Nexus-Image-Asset"));
      const storage=response.headers.get("X-Nexus-Image-Storage");
      const previewNotice=storage==="unresolved"
        ?"Görsel oluşturuldu. Kalıcı kayıt doğrulanamadı. Bu kopyayı indirebilirsin."
        :storage==="unavailable"?"Görsel oluşturuldu. Kalıcı kayıt kullanılamıyor. Bu kopyayı indirebilirsin."
        :"Görsel oluşturuldu. Bu oturumda görüntülenebilir; saklamak için indir.";
      finish(assetId?"Görsel oluşturuldu ve kaydedildi.":previewNotice,assetId);
    }catch(error){
      if(!controller.signal.aborted)finish(imageErrorMessage(error instanceof Error&&error.message==="invalid_response"?"invalid_response":undefined,0));
    }finally{
      if(controller.signal.aborted&&!removedIds.current.has(targetChatId))finish("Görsel oluşturma durduruldu.");
      if(abortRef.current===controller){abortRef.current=null;setBusy(false);setStreamingMessageId(null);}
    }
  }

  const changeCanvas=useCallback((doc:CanvasDoc|null)=>{
    if(!userId||canvasAccountRef.current!==userId)return;
    setCanvasDoc(doc);
    let saved=false;
    try{saved=writeCanvasDraft(window.sessionStorage,userId,doc);}catch{/* storage unavailable */}
    if(!saved)setNotice("Canvas sekme kaydı güncellenemedi. Son düzenlemeleri kaybetmemek için dosyayı indir.");
  },[userId]);
  const confirmCanvasReplacement=useCallback(()=>!canvasDoc||(!canvasHasUnsavedChanges(canvasDoc)&&(canvasDoc.versions?.length??0)<=1)||window.confirm("Canvas düzenlemeleri ve oturum içi sürümleri kapanacak. Devam edilsin mi?"),[canvasDoc]);
  const openMessageCanvas=useCallback((doc:CanvasDoc)=>{if(confirmCanvasReplacement())changeCanvas(initializeCanvasVersions(doc,uid()));},[confirmCanvasReplacement,changeCanvas]);

  function recoverTurn(manual:boolean) {
    if(busy || !activeChat || !recovery || recovery.assistantId!==activeChat.messages.at(-1)?.id)return;
    const turn=activeChat.messages.at(-2);
    if(turn?.role!=="user")return;
    if(input.trim() && input.trim()!==turn.content || editingMessageId && editingMessageId!==turn.id){
      setNotice("Önce mevcut taslağını tamamla.");return;
    }
    if(manual){
      setInput(turn.content);
      setEditingMessageId(turn.id);
      setModelPickerOpen(true);
      textareaRef.current?.blur();
      return;
    }
    void send(turn.content,{regenerateFrom:activeChat.messages.slice(0,-1),continuationModel:"auto"});
  }

  function submitComposer() {
    if(area==="chat"&&!editingMessageId&&input.trim()&&routeWorkRequest(input)){forwardWorkDraft.current=true;setNotice("Bu işlem Çalışma moduna ait. Çalışma’ya geçerek mevcut isteğini gönderebilirsin.");return;}
    if(area==="work"&&!busy&&!abortRef.current&&!attachmentReadRef.current&&!files.length&&!editingMessageId&&activeChat&&!activeChat.gemId&&!activeChat.projectId&&!imageCreationPrompt(input)){
      const intent=routeWorkRequest(input);
      if(intent){if(!confirmCanvasReplacement())return;try{sessionStorage.setItem(WORK_REQUEST_KEY,encodeWorkHandoff(userId,intent));router.push("/workspace#"+intent.tool);return;}catch{setNotice("Çalışma aracı açılamadı; normal yanıt kullanılacak.");}}
    }
    if (editingMessageId && activeChat) {
      const idx = activeChat.messages.findIndex((m) => m.id === editingMessageId);
      if (idx >= 0) {
        void send(undefined, { editIndex: idx });
        return;
      }
    }
    void send();
  }

  const appearance = normalizeAppearance(prefs.appearance);
  useEffect(() => {
    if (!loading && appearance.motion === "reduced") {
      window.dispatchEvent(new Event("nexus:motion"));
    }
  }, [loading, appearance.motion]);

  if (loading || !userId) {
    return <NexusSplash />;
  }

  const brandHome=Boolean(activeChat&&!activeGem&&!busy&&activeChat.messages.every(m=>m.id==="intro"));
  const verifiedAdmin=Boolean(userId&&adminAccountId===userId);
  const starter=(p:string)=>{setInput(p);textareaRef.current?.focus();};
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
        activeId={activeId}
        onSelectChat={(id) => {
          if(!chats.some(c=>c.id===id&&conversationArea(c)===area))return;
          if(id!==activeId){attachmentEpochRef.current++;attachmentTargetRef.current={account:userId,chat:id};setFiles([]);setInput("");setEditingMessageId(null);}
          setActiveId(id);
          if (window.innerWidth <= 820) setMobileMenu(false);
        }}
        onMoveChat={(chat)=>{
          if(busy||abortRef.current||attachmentReadRef.current||files.length||editingMessageId)return;
          const next=conversationArea(chat)==="chat"?"work":"chat";
          if(!window.confirm(next==="work"?"Bu konuşmanın tamamı Çalışma geçmişine taşınsın mı?":"Bu konuşmanın tamamı Sohbet geçmişine taşınsın mı?"))return;
          updateChat(chat.id,c=>({...c,area:next,messages:persistConversationArea(c.messages,next),projectId:next==="chat"?undefined:c.projectId,updatedAt:Date.now()}));
          if(activeId===chat.id){setInput("");setEditingMessageId(null);setRecovery(null);setActiveId("");}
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
          if(serverTurnRef.current?.chatId===id){setNotice("Önce devam eden yanıtı durdur.");return;}
          if (!window.confirm("Bu sohbet silinsin mi?")) return;
          removedIds.current.add(id);
          const draft = pendingChatDrafts.current.get(id);
          if (pendingChatDrafts.current.delete(id)) storeChatDrafts(userId, pendingChatDrafts.current);
          for(const preview of imagePreviewsRef.current.filter(p=>p.chatId===id))URL.revokeObjectURL(preview.url);
          imagePreviewsRef.current=imagePreviewsRef.current.filter(p=>p.chatId!==id);setImagePreviews(imagePreviewsRef.current);
          chatWrites.current = chatWrites.current.then(async () => {
            const deleted=await deleteCloudChats(supabase,userId,{kind:"single",id});
            if (!deleted) {
              removedIds.current.delete(id);
              const original = chats.find(c => c.id === id);
              if (draft) {
                pendingChatDrafts.current.set(id, draft);
                if(!draft.localReason)dirtyChatIdsRef.current.add(id);
                storeChatDrafts(userId, pendingChatDrafts.current);
              }
              if (original) setChats(current => current.some(c => c.id === id) ? current : [...current, original]);
              setNotice("Sohbet buluttan silinemedi. Tekrar deneyebilirsin.");
            }
          });
          const remaining = chats.filter(c => !removedIds.current.has(c.id));
          const visible = visibleChats.find(c => !removedIds.current.has(c.id));
          if(activeId===id){attachmentEpochRef.current++;attachmentTargetRef.current={account:userId,chat:""};setFiles([]);setInput("");setEditingMessageId(null);}
          if (activeId === id && !visible) {
            const fresh = newChat(undefined,area);
            fresh.projectId = projectFilter || undefined;
            remaining.unshift(fresh);
            setActiveId(fresh.id);
            setArchiveView(false);
            setSearch("");
            setFiles([]);
            setInput("");
            setEditingMessageId(null);
          } else if (activeId === id && visible) setActiveId(visible.id);
          setChats(remaining);
          chatWrites.current = chatWrites.current.then(async () => {
            const { error } = await supabase.from("nexus_chats").delete().eq("id", id).eq("user_id", userId);
            if (error) setNotice("Sohbet buluttan silinemedi. Bağlantını kontrol et.");
          });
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
          <TopBar
            dropdownOpen={modelPickerOpen} setDropdownOpen={setModelPickerOpen}
            chatTitle={activeChat?.title || "NEXUS"}
            search={search}
            onSearchChange={(value)=>{setSearch(value);setSidebarOpen(true);}}
            activeGem={activeGem}
            provider={provider}
            selectedModelId={effectiveModelId}
            models={models}
            onRefreshModels={async () => {
              try {
                const response = await fetch("/api/models", {cache: "no-store"});
                const data = await response.json();
                if (!response.ok) throw new Error(data.error || "Model listesi alınamadı.");
                const catalog=normalizeAccountModels(data,userId);
                if(!catalog.matches)throw new Error("Hesap durumu doğrulanamadı. Sayfayı yenile.");
                setPlanStatus(catalog.plan);
                setModels(catalog.models);
                setModelsError(catalog.note);
              } catch (error) {
                setModelsError(error instanceof Error ? error.message : "Model listesi alınamadı.");
              }
            }}
            modelsError={modelsError}
            hasPro={planStatus?.accountId === userId && planStatus?.plan === "pro"}
            favoriteModelIds={Array.isArray(prefs.favoriteModelIds)?prefs.favoriteModelIds.filter(id=>typeof id==="string").slice(0,100):[]}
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
              changeCanvas(initializeCanvasVersions({
                      title: "App.jsx",
                      language: "jsx",
                      content:
                        "export default function App() {\n  const [count, setCount] = useState(0);\n  return (\n    <div className=\"p-8 text-center\">\n      <h1 className=\"text-2xl font-bold mb-4\">NEXUS Canvas 2.0</h1>\n      <button onClick={() => setCount(c => c + 1)} className=\"px-4 py-2 bg-blue-600 text-white rounded-lg\">\n        Tıklandı: {count}\n      </button>\n    </div>\n  );\n}",
                    },uid()));
            }}
            onExportChat={()=>{if(activeChat)downloadChatFile(serializeChatMarkdown(activeChat.messages),"text/plain;charset=utf-8","nexus-sohbet.md");}}
            onMenuToggle={() => {
              if (window.innerWidth <= 820) setMobileMenu((v) => !v);
              else setSidebarOpen((v) => !v);
            }}
          />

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
              setInput(m.content);
              setEditingMessageId(m.id);
              textareaRef.current?.focus();
            }}
            onSpeakText={(t) => {
              if (!("speechSynthesis" in window)) return;
              window.speechSynthesis.cancel();
              const u = new SpeechSynthesisUtterance(t);
              u.lang = "tr-TR";
              window.speechSynthesis.speak(u);
            }}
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
              attachmentEpochRef.current++;attachmentTargetRef.current={account:userId,chat:fork.id};markDirty(fork.id);setChats(prev=>[fork,...prev]);setActiveId(fork.id);setInput("");setFiles([]);setEditingMessageId(null);setArchiveView(false);setNotice("Sohbetin bağımsız bir dalı oluşturuldu.");
            }}
            onFeedback={(message,vote)=>{
              if(!activeChat||busy)return;
              updateChat(activeChat.id,c=>({...c,updatedAt:Date.now(),messages:c.messages.map(m=>m.id===message.id?{...m,feedback:m.feedback===vote?undefined:vote}:m)}));
            }}
            onOpenCanvas={openMessageCanvas}
          />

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
            onCancelEdit={() => {
              setEditingMessageId(null);
              setInput("");
            }}
            files={files}
            onRemoveFile={(idx) => setFiles((prev) => prev.filter((_, j) => j !== idx))}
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
          accountId={userId}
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
          importRef={importRef}
          onExportAll={()=>downloadChatFile(serializeAccountBackup(userId,chats,prefs),"application/json","nexus-6.1-yedek.json")}
          onImportBackup={async (file) => {
            if (!file) return;
            try {
              const parsed = JSON.parse(await file.text());
              if (parsed?.accountId && parsed.accountId !== userId) {
                setNotice("Bu yedek başka bir hesaba ait.");
                return;
              }
              if (!Array.isArray(parsed?.chats)) throw new Error();
              setChats((prev) => [...parsed.chats, ...prev]);
              setNotice("Yedek içe aktarıldı.");
            } catch {
              setNotice("Sohbet yedeği okunamadı.");
            }
          }}
          onClearAllChats={async () => {
            if(serverTurnRef.current){setNotice("Önce devam eden yanıtı durdur.");return;}
            if (!window.confirm("Tüm sohbetler silinsin mi?")) return;
            chats.forEach(c => removedIds.current.add(c.id));
            const drafts = pendingChatDrafts.current;
            pendingChatDrafts.current = new Map();
            storeChatDrafts(userId, pendingChatDrafts.current);
            await chatWrites.current;
            const deleted=await deleteCloudChats(supabase,userId,{kind:"all"});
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
            attachmentEpochRef.current++;attachmentTargetRef.current={account:userId,chat:""};
            setArchiveView(false); setProjectFilter(""); setSearch(""); setInput(""); setFiles([]); setEditingMessageId(null);
            areaSelection.current={chat:"",work:""};areaDrafts.current={chat:"",work:""};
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
