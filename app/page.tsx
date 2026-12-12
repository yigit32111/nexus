"use client";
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
import {isImageCandidate,prepareLocalImage} from "../lib/chat/local-image-input";
import {chatImageSize} from "../lib/chat/image-prompt";
import {isClipFile,extractClipSheet} from "../lib/chat/clip-frames";
import {nativeClipCandidate,MAX_NATIVE_CLIP_BYTES} from "../lib/core/clip-input";

import {canContinue,CONTINUATION_PROMPT} from "../lib/chat/completion-state";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { Sparkles } from "lucide-react";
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
  ALLOWED_TYPES,
  MAX_FILES,
  buildEnhancedPrompt,
  detectMemoryCandidates,
  fileToDataUrl,
  newChat,
  safeMessageList,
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
import {readCloudChatHistory,writeCloudChat,type CloudChat} from "../lib/chat/cloud-history";
import {readCloudChatChanges} from "../lib/chat/cloud-changes";
import {deleteCloudChats} from "../lib/chat/cloud-delete";
import {createHistoryRefreshGate,HISTORY_REFRESH_INTERVAL_MS} from "../lib/chat/history-refresh";
import {planChatWrites,resolveChatWriteVersion,acknowledgeChatDraft,mergeRemoteChatRows,type ChatWriteAcknowledgement} from "../lib/chat/sync-state";
import {chatStorageKey,draftStorageKey,readStoredChats,storeChatDrafts as persistChatDrafts,readCloudChat as decodeCloudChat} from "../lib/chat/browser-storage";
import { Composer } from "../components/Composer";



import { LiveVoiceModal } from "../components/LiveVoiceModal";
import { NexusSplash } from "../components/NexusBrand";
import {NexusHomeActions} from "../components/NexusHomeActions";
import {NexusMobileNav} from "../components/NexusMobileNav";

const CanvasPanel=dynamic(()=>import("../components/CanvasPanel").then(m=>m.CanvasPanel),{ssr:false});
const GemModal=dynamic(()=>import("../components/GemModal").then(m=>m.GemModal),{ssr:false});
const SettingsModal=dynamic(()=>import("../components/SettingsModal").then(m=>m.SettingsModal),{ssr:false});

const chatDecodeOptions={decode:safeMessageList,uid};
const readCloudChat=(row:CloudChat,gemId?:string)=>decodeCloudChat(row,safeMessageList,gemId);
function storeChatDrafts(accountId:string,drafts:ReadonlyMap<string,Chat>){
 try{return persistChatDrafts(window.sessionStorage,accountId,drafts);}catch{return false;}
}
function loadBrowserChats(storage:"localStorage"|"sessionStorage",key:string){
 try{return readStoredChats(window[storage],key,chatDecodeOptions);}catch{return [];}
}

export default function Home() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [userId, setUserId] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [syncStatus, setSyncStatus] = useState("Bağlanıyor");

  const [chats, setChats] = useState<Chat[]>([]);
  const refreshSnapshot=useRef<Chat[]>([]);
  useEffect(()=>{refreshSnapshot.current=chats;},[chats]);
  const [activeId, setActiveId] = useState("");
  const [input, setInput] = useState("");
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
  const attachmentReadRef=useRef(false);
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

  const fileRef = useRef<HTMLInputElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const {isRecording,toggleDictate,cancelDictation}=useDictation({input,onInput:setInput,onNotice:setNotice,textareaRef});
  const chatWrites = useRef(Promise.resolve());
  const pendingCloudWrites = useRef(0);
  const pendingChatDrafts = useRef(new Map<string, Chat>());
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const historyIncomplete = useRef(false);
  const chatWriteVersions = useRef(new Map<string, ChatWriteAcknowledgement>());
  const chatWriteConflicts = useRef(new Set<string>());
  const removedIds = useRef(new Set<string>());
  const dirtyChatIdsRef = useRef<Set<string>>(new Set());

  const activeChat = chats.find((c) => c.id === activeId) || null;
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
    () =>
      chats
        .filter(
          (c) =>
            Boolean(c.archived) === archiveView && (!projectFilter || c.projectId === projectFilter) &&
            c.title.toLocaleLowerCase("tr-TR").includes(search.toLocaleLowerCase("tr-TR"))
        )
        .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.updatedAt - a.updatedAt),
    [chats, archiveView, search, projectFilter]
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
  const isGroqProvider = provider === "GROQ";

  useEffect(() => {
    document.documentElement.dataset.theme = prefs.theme;
  }, [prefs.theme]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 190)}px`;
  }, [input]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let verifiedAccountId: string | undefined;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (signal.aborted || event === "INITIAL_SESSION") return;
      if (event !== "SIGNED_OUT" && (!verifiedAccountId || session?.user.id === verifiedAccountId)) return;
      controller.abort();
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
      setChats([]);
      const canvasAccount=canvasAccountRef.current;
      canvasAccountRef.current="";
      try{if(canvasAccount)writeCanvasDraft(window.sessionStorage,canvasAccount,null);}catch{/* storage unavailable */}
      setCanvasDoc(null);
      window.location.replace(session ? "/" : "/login");
    });
    async function init() {
      const { data, error } = await supabase.auth.getUser();
      if (signal.aborted) return;
      if (error || !data.user) {
        router.replace("/login");
        setLoading(false);
        return;
      }
      const id = data.user.id;
      verifiedAccountId = id;
      canvasAccountRef.current=id;
      try{setCanvasDoc(readCanvasDraft(window.sessionStorage,id));}catch{/* storage unavailable */}
      setUserId(id);
      setEmail(data.user.email || "");
      setSyncStatus("Bulut verileri yükleniyor");

      const [cloudChatResult, projectResult, cloudPrefsResult, statusResponse, modelResponse] = await Promise.all([
        readCloudChatHistory(supabase, id, signal),
        supabase.from("nexus_projects").select("id,name").eq("user_id", id)
          .order("created_at", { ascending: false }).limit(100).abortSignal(signal),
        supabase.from("nexus_user_settings").select("prefs").eq("user_id", id)
          .abortSignal(signal).maybeSingle(),
        fetch("/api/status", { cache: "no-store", signal }).catch(() => null),
        fetch("/api/models", { cache: "no-store", signal }).catch(() => null),
      ]);
      if (signal.aborted) return;

      const stored = new Map(loadBrowserChats("localStorage",chatStorageKey(id)).map(chat => [chat.id, chat]));
      const drafts = new Map(loadBrowserChats("sessionStorage",draftStorageKey(id)).map(chat => [chat.id, chat]));
      for (const [draftId, draft] of drafts) {
        const cached = stored.get(draftId);
        if (cached?.localReason === "conflict" && !draft.localReason) drafts.set(draftId, cached);
        else stored.set(draftId, draft);
      }
      const localChats: Chat[] = [...stored.values()].map(chat => {
        if (chat.localReason !== "conflict") return chat;
        const recovered: Chat = { ...chat, id: uid(), title: `Yerel kopya: ${chat.title}`, localReason: "recovered" };
        if (drafts.delete(chat.id)) drafts.set(recovered.id, recovered);
        return recovered;
      });
      pendingChatDrafts.current = drafts;

      const localById = new Map(localChats.map(chat => [chat.id, chat]));
      const loadedById = cloudChatResult.complete ? new Map(localChats.filter(chat => chat.localReason).map(chat => [chat.id, chat])) : localById;
      for (const row of cloudChatResult.data) {
        const local = localById.get(row.id);
        const cloud = readCloudChat(row, local?.gemId);
        if (cloudChatResult.complete || !local || cloud.updatedAt > local.updatedAt) {
          loadedById.set(row.id, cloud);
        }
      }
      for (const draft of drafts.values()) {
        loadedById.set(draft.id, draft);
        if (!draft.localReason) dirtyChatIdsRef.current.add(draft.id);
      }
      const loadedChats = [...loadedById.values()].sort((a, b) => b.updatedAt - a.updatedAt);
      historyIncomplete.current = !cloudChatResult.complete;
      if (historyIncomplete.current) setSyncStatus("Bulut geçmişi eksik, yeniden denenecek");
      else setSyncStatus(loadedChats.length ? "Buluttan yüklendi" : "Hazır");
      if (!loadedChats.some(c => !c.archived)) loadedChats.unshift(newChat());
      setChats(loadedChats);
      setActiveId(loadedChats.find(c => !c.archived)!.id);

      let savedPrefs: any = {};
      try {
        savedPrefs = JSON.parse(localStorage.getItem(preferenceStorageKey(id)) || "{}");
      } catch {
        savedPrefs = {};
      }

      if(!projectResult.error)setProjects(projectResult.data||[]);

      const hydrated=hydrateAccountPrefs(cloudPrefsResult.data?.prefs,savedPrefs);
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

    init().catch(() => {
      if (!signal.aborted) setLoading(false);
    });
    return () => {
      controller.abort();
      subscription.unsubscribe();
    };
  }, [router, supabase, cancelDictation]);

  useEffect(() => {
    if (!userId || loading) return;
    const drafts = pendingChatDrafts.current;
    for (const chat of chats) {
      if (removedIds.current.has(chat.id)) continue;
      if ((dirtyChatIdsRef.current.has(chat.id) && !chat.localReason) || chat.localReason === "conflict") {
        drafts.set(chat.id, chat);
      }
    }
    const hasConflict = chats.some(chat => chat.localReason === "conflict");
    try {
      localStorage.setItem(chatStorageKey(userId), JSON.stringify(chats));
      for (const [id, draft] of drafts) if (draft.localReason) drafts.delete(id);
      if (hasConflict) setNotice("Sohbetin yerel kopyası korundu. Bulut sürümünü ayrı görmek için sayfayı yenile.");
    } catch {
      if (hasConflict) setNotice("Yerel kopya tarayıcıya kaydedilemedi. Sayfayı yenilemeden önce sohbeti dışa aktar.");
    }
    if (!storeChatDrafts(userId, drafts) && drafts.size && !hasConflict) {
      setNotice("Taslak tarayıcıya kaydedilemedi. Sayfayı yenilemeden önce sohbeti dışa aktar.");
    }
  }, [chats, userId, loading]);

  useEffect(() => {
    const retry = () => setReconnectAttempt(previous => previous + 1);
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, []);

  useEffect(() => {
    if (!userId || loading || !prefsLoaded) return;
    try {
      localStorage.setItem(preferenceStorageKey(userId), JSON.stringify(prefs));
    } catch {
      /* ignore */
    }
    let current=true;
    const timer = window.setTimeout(async () => {
      const { error } = await supabase
        .from("nexus_user_settings")
        .upsert(
          { user_id: userId, prefs, updated_at: new Date().toISOString() },
          { onConflict: "user_id" }
        );
      if(!current)return;
      if(!error){
        const choice=normalizeChatSpendingPreference(prefs.chatSpendingPreference);
        setSavedSpendingChoice(choice?{accountId:userId,choice}:null);
      }
      setSyncStatus(error ? "Hafıza yerel olarak kaydedildi" : "Hafıza ve ayarlar kaydedildi");
    }, 650);
    return () => {current=false;window.clearTimeout(timer);};
  }, [prefs, prefsLoaded, userId, loading, supabase]);

  useEffect(() => {
    if (!userId || loading || chats.length === 0 || busy) return;
    const timer = window.setTimeout(async () => {
      const ownsWrites = () => canvasAccountRef.current === userId;
      if (!ownsWrites()) return;
      const dirtyIds = dirtyChatIdsRef.current;
      if (!dirtyIds.size) return;

      const rows = planChatWrites(chats,dirtyIds,userId);

      dirtyChatIdsRef.current.clear();
      if (!rows.length) return;

      pendingCloudWrites.current++;
      chatWrites.current = chatWrites.current.then(async () => {
        let saved = false;
        let failed = false;
        let conflicted = false;
        for (const { snapshot, expected, values } of rows) {
          if (!ownsWrites()) return;
          const { id } = values;
          if (removedIds.current.has(id) || chatWriteConflicts.current.has(id)) continue;
          const acknowledged = chatWriteVersions.current.get(id);
          const version = resolveChatWriteVersion(expected,acknowledged);
          const result = await writeCloudChat(supabase, values, version).catch(() => ({ status: "error" } as const));
          if (!ownsWrites()) return;
          if (removedIds.current.has(id)) continue;
          if (result.status === "saved") {
            chatWriteVersions.current.set(id, { previous: expected, saved: result.version });
            const drafts = pendingChatDrafts.current;
            const pending = acknowledgeChatDraft(drafts.get(id),snapshot,result.version);
            if(pending)drafts.set(id,pending);
            else drafts.delete(id);
            storeChatDrafts(userId, drafts);
            setChats(current => current.map(chat => chat.id === id ? { ...chat, cloudVersion: result.version } : chat));
            saved = true;
          } else if (result.status === "conflict") {
            chatWriteConflicts.current.add(id);
            setChats(current => current.map(chat => chat.id === id ? { ...chat, localReason: "conflict" } : chat));
            conflicted = true;
          } else {
            dirtyChatIdsRef.current.add(id);
            failed = true;
          }
        }
        if (conflicted) {
          setSyncStatus("Bulut kaydıyla çakışma");
        } else if (failed) setSyncStatus("Sohbet yerel olarak kaydedildi");
        else if (saved) setSyncStatus("Tüm değişiklikler eşitlendi");
      }).finally(() => { pendingCloudWrites.current--; });
    }, 850);
    return () => window.clearTimeout(timer);
  }, [chats, userId, loading, busy, reconnectAttempt, supabase]);

  useEffect(() => {
    if (!userId || loading || busy) return;
    const controller = new AbortController();
    const refreshGate=createHistoryRefreshGate();

    async function refreshChats() {
      if(!refreshGate.begin(performance.now(),!controller.signal.aborted&&document.visibilityState==="visible"&&!pendingCloudWrites.current))return;
      try {
        let data: CloudChat[] | null;
        if (historyIncomplete.current) {
          const result = await readCloudChatHistory(supabase, userId, controller.signal);
          if (!result.complete || controller.signal.aborted || pendingCloudWrites.current) return;
          data = result.data;
          historyIncomplete.current = false;
          setSyncStatus("Buluttan yüklendi");
        } else {
          data=await readCloudChatChanges(supabase,userId,refreshSnapshot.current,controller.signal);
          if(controller.signal.aborted||pendingCloudWrites.current)return;
        }
        if (!data) return;
        const rows=data;
        setChats(current=>mergeRemoteChatRows(current,rows,{
          accountId:userId,removed:removedIds.current,dirty:dirtyChatIdsRef.current,conflicts:chatWriteConflicts.current,
        },readCloudChat));
      } finally {
        refreshGate.finish();
      }
    }

    const refresh = () => { void refreshChats().catch(() => {}); };
    const interval = window.setInterval(refresh,HISTORY_REFRESH_INTERVAL_MS);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [userId, loading, busy, supabase]);


  const markDirty = useCallback((id: string) => {
    dirtyChatIdsRef.current.add(id);
  }, []);

  const createChat = useCallback(
    (gemId?: string) => {
      const c = newChat(gemId);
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
    [markDirty]
  );

  function updateChat(id: string, updater: (chat: Chat) => Chat) {
    markDirty(id);
    setChats((prev) => prev.map((c) => (c.id === id ? updater(c) : c)));
  }

  function patchMessages(id: string, messages: Message[]) {
    updateChat(id, (c) => ({ ...c, messages, updatedAt: Date.now() }));
  }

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

  async function handleFiles(list: FileList | null) {
    if (!list?.length || attachmentReadRef.current || !userId || !activeChat || busy) return;
    const chosen = Array.from(list);
    if (files.length + chosen.length > MAX_FILES) {
      setNotice(`Bir mesajda en fazla ${MAX_FILES} dosya ekleyebilirsin.`);
      return;
    }
    const added: UploadAttachment[] = [];
    const target={account:userId,chat:activeChat.id,epoch:attachmentEpochRef.current};
    const stillCurrent=()=>canRestoreAttachmentDraft(target,{...attachmentTargetRef.current,epoch:attachmentEpochRef.current},canvasAccountRef.current,removedIds.current.has(target.chat));
    attachmentReadRef.current=true;
    let errorNotice="";
    try {
    for (const file of chosen) {
      if(!stillCurrent())return;
      if(isClipFile(file)){
        setNotice("Video kareleri cihazında hazırlanıyor; ses analiz edilmeyecek.");
        try{
          const sampled=await extractClipSheet(file);
          if(!stillCurrent())return;
          const nativeType=file.type==="video/mp4"||file.type==="video/webm"?file.type:/\.mp4$/i.test(file.name)?"video/mp4":"video/webm";
          const native=chosen.length===1&&!files.length&&file.size<=MAX_NATIVE_CLIP_BYTES&&nativeClipCandidate(models,effectiveModelId)&&window.confirm("Videonun tamamı (ses içerebilir) OpenRouter ve seçilen ücretsiz modele gönderilecek. Tam video analizi istiyor musun? İptal edersen yalnızca dört örnek kare gönderilir.");
          if(native){
            const normalized=new File([file],file.name,{type:nativeType});
            added.push({name:file.name.replace(/[\u0000-\u001f\u007f]/g,"").slice(0,180),type:nativeType,size:file.size,dataUrl:await fileToDataUrl(normalized)});
          }else added.push(sampled);
        }catch{errorNotice="Video okunamadı. 60 saniye ve 50 MB altında, tarayıcının desteklediği bir MP4 veya WebM dene.";}
        continue;
      }
      if(isImageCandidate(file)){
        try{
          const prepared=await prepareLocalImage(file);
          if(!stillCurrent())return;
          added.push({name:prepared.name,type:prepared.type,size:prepared.size,dataUrl:await fileToDataUrl(prepared)});
        }catch(error){
          const code=error instanceof Error?error.message:"";
          errorNotice=code==="image_size"?"Görsel boyutu sınırı aşıldı. JPEG, PNG veya WebP olarak 5 MB altında bir dosya seç.":code==="image_dimensions"?"Görsel çözünürlüğü çok büyük. Daha küçük bir kopyasını seç.":"Görsel bu tarayıcıda okunamadı. HEIC/HEIF ise Fotoğraflar uygulamasından JPEG veya PNG olarak dışa aktar ya da ekran görüntüsünü ekle.";
        }
        continue;
      }
      // Browsers can report CSV as text/plain, an Excel MIME type or no MIME.
      const csv = /\.csv$/i.test(file.name) && ["", "text/plain", "text/csv", "application/vnd.ms-excel", "application/octet-stream"].includes(file.type);
      const docx = /\.docx$/i.test(file.name) && ["", "application/octet-stream", "application/zip", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"].includes(file.type);
      const xlsx = /\.xlsx$/i.test(file.name) && ["", "application/octet-stream", "application/zip", "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"].includes(file.type);
      const pptx = /\.pptx$/i.test(file.name) && ["", "application/octet-stream", "application/zip", "application/vnd.ms-powerpoint", "application/vnd.openxmlformats-officedocument.presentationml.presentation"].includes(file.type);
      const type = csv ? "text/csv" : docx ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : xlsx ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : pptx ? "application/vnd.openxmlformats-officedocument.presentationml.presentation" : file.type;
      if (!ALLOWED_TYPES.includes(type)) {
        setNotice(`${file.name}: Bu dosya türü desteklenmiyor.`);
        continue;
      }
      const image = type.startsWith("image/");
      const limit = image ? 5 : type === "application/pdf" ? 8 : 2;
      if (file.size > limit * 1024 * 1024) {
        setNotice(`${file.name}: En fazla ${limit} MB olabilir.`);
        continue;
      }
      try {
        added.push({
          name: file.name,
          type,
          size: file.size,
          dataUrl: await fileToDataUrl(type === file.type ? file : new File([file], file.name, {type})),
        });
      } catch {
        setNotice(`${file.name}: Dosya okunamadı.`);
      }
    }
    if(stillCurrent()){
      if(added.length)setFiles(prev=>[...prev,...added].slice(0,MAX_FILES));
      if(errorNotice)setNotice(errorNotice);
      else if(added.some(f=>f.type.startsWith("video/")))setNotice("Tam video hazır. Gönderdiğinde yalnızca uygun ücretsiz modele iletilir.");
      else if(added.some(f=>f.name.endsWith(" [4 video karesi].jpg")))setNotice("4 video karesi hazır. Ses ve kareler arasındaki olaylar analiz edilmez.");
      else if(added.length)setNotice("");
    }
    }finally{attachmentReadRef.current=false;if(fileRef.current)fileRef.current.value="";}
  }

  function stopGeneration() {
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
    const rawContent = (text ?? input).trim();
    if ((!rawContent && !files.length && !opts?.regenerateFrom) || busy || abortRef.current || !activeChat || opts?.signal?.aborted) return "";

    const targetChatId = activeChat.id;
    // Only a fresh, explicit typed creation request can invoke the paid image tool.
    // Never create an image from an assistant reply, a regeneration, voice or an attachment.
    const imagePrompt=imageCreationPrompt(rawContent);
    const semanticImageRouting=text===undefined&&!files.length&&!editingMessageId&&opts?.editIndex===undefined&&!opts?.liveVoice&&!opts?.quickRefine&&!opts?.regenerateFrom&&!opts?.continuationModel;
    if(imagePrompt&&!files.length&&text===undefined&&!opts?.liveVoice&&!opts?.quickRefine&&!opts?.regenerateFrom&&!opts?.continuationModel){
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
    const {outgoing,userText}=prepareOutgoingTurn({history:activeChat.messages,regenerateFrom:opts?.regenerateFrom,editIndex:opts?.editIndex,rawContent,attachments:meta,uid,now:Date.now});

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

    patchMessages(targetChatId, [...outgoing, initialAssistant]);
    // Live is a separate input surface; leave the unsent text and attachments intact.
    if(!opts?.liveVoice){setInput("");setFiles([]);setEditingMessageId(null);}
    setBusy(true);
    setStreamingMessageId(assistantId);
    setNotice("");

    const controller = new AbortController();
    abortRef.current = controller;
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

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          stream: true,
          semanticImageRouting,
          messages:wireChatMessages(outgoing),
          memory: prefs.cloudMemory!==true && prefs.memoryMode !== "off" && !activeChat.projectId ? approvedMemory.map((m) => `• [${m.category}] ${m.text}`).join("\n") : "",
          projectId: activeChat.projectId,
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
            smartContext: prefs.smartContext !== false,
            semanticEmbeddings: prefs.semanticEmbeddings===true,
            systemPrompt: prefs.systemPrompt,
            gemId: activeGem?.id || "",
            gemInstruction: activeGem?.instruction || "",
            webSearch: false, // Server detects explicit research intent; no persistent composer toggle.
             webAccess: prefs.webAccess!==false,
             skipResponseCache: Boolean(opts?.regenerateFrom || opts?.quickRefine),
            codeExecution: false,
            liveVoice: opts?.liveVoice === true,
            voiceLanguage: opts?.liveVoice ? opts.voiceLanguage : undefined,
          },
          attachments: selectedFiles,
        }),
      });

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
      if(abortRef.current===controller){abortRef.current=null;setBusy(false);setStreamingMessageId(null);}
      markDirty(targetChatId);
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

  const changeCanvas=(doc:CanvasDoc|null)=>{
    if(!userId||canvasAccountRef.current!==userId)return;
    setCanvasDoc(doc);
    let saved=false;
    try{saved=writeCanvasDraft(window.sessionStorage,userId,doc);}catch{/* storage unavailable */}
    if(!saved)setNotice("Canvas sekme kaydı güncellenemedi. Son düzenlemeleri kaybetmemek için dosyayı indir.");
  };
  const confirmCanvasReplacement=()=>!canvasDoc||(!canvasHasUnsavedChanges(canvasDoc)&&(canvasDoc.versions?.length??0)<=1)||window.confirm("Canvas düzenlemeleri ve oturum içi sürümleri kapanacak. Devam edilsin mi?");
  const openMessageCanvas=(doc:CanvasDoc)=>{if(confirmCanvasReplacement())changeCanvas(initializeCanvasVersions(doc,uid()));};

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
        canvasDoc ? "canvas-active" : ""
      }`}
      data-accent={appearance.accent}
      data-density={appearance.density}
      data-motion={appearance.motion}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        void handleFiles(e.dataTransfer.files);
      }}
    >
      <ChatFileDropOverlay visible={isDragging}/>

      <Sidebar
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
          if(id!==activeId){attachmentEpochRef.current++;attachmentTargetRef.current={account:userId,chat:id};setFiles([]);setInput("");setEditingMessageId(null);}
          setActiveId(id);
          if (window.innerWidth <= 820) setMobileMenu(false);
        }}
        onRenameChat={(chat) => {
          const name = window.prompt("Sohbet adını yaz:", chat.title);
          if (name?.trim()) updateChat(chat.id, (c) => ({ ...c, title: name.trim().slice(0, 100) }));
        }}
        onToggleChatFlag={(id, key) =>
          updateChat(id, (c) => ({ ...c, [key]: !c[key], updatedAt: Date.now() }))
        }
        onDeleteChat={(id) => {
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
            const fresh = newChat();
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
        <section className={`main-area${brandHome&&!canvasDoc?" brand-home nexus-gold-atmosphere":""}`}>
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
            canvasOpen={Boolean(canvasDoc)}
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

          <ChatProjectTools projects={projects} filter={projectFilter} activeProjectId={activeChat?.projectId}
            hasActiveChat={Boolean(activeChat)} busy={busy} onFilter={setProjectFilter}
            onAssign={projectId=>{if(activeChat)updateChat(activeChat.id,c=>({...c,projectId:projectId||undefined,updatedAt:Date.now()}));}}/>
          {recovery && activeChat && recovery.account===userId && recovery.chat===activeChat.id &&
            recovery.epoch===attachmentEpochRef.current && recovery.assistantId===activeChat.messages.at(-1)?.id && (
            <div role="group" aria-label="Ücretsiz model seçenekleri">
              <button disabled={busy} onClick={()=>recoverTurn(false)}>Auto ile yeniden dene</button>
              <button disabled={busy} onClick={()=>recoverTurn(true)}>Manuel model seç</button>
            </div>
          )}
          <MessageList
            activeChat={activeChat?{...activeChat,messages:activeChat.messages.map(m=>{
              const preview=imagePreviews.find(p=>p.accountId===userId&&p.chatId===activeChat.id&&p.messageId===m.id);
              const assetUrl=userId&&imageHistoryAccountId===userId&&m.role==="assistant"?imageAssetUrl(m.imageAssetId):undefined;
              return preview?{...m,imageUrl:preview.url}:assetUrl?{...m,imageUrl:assetUrl}:m;
            })}:null}
            activeGem={activeGem}
            email={email}
            busy={busy}
            streamingMessageId={streamingMessageId}
            endRef={endRef}
            onSelectStarterPrompt={(p) => setInput(p)}
            onTriggerFileUpload={() => fileRef.current?.click()}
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
              const fork:Chat={...newChat(activeChat.gemId),title:titleFrom("Dal: "+activeChat.title),projectId:activeChat.projectId,messages:activeChat.messages.slice(0,index+1).map(m=>({...m,id:uid()})),updatedAt:Date.now()};
              attachmentEpochRef.current++;attachmentTargetRef.current={account:userId,chat:fork.id};markDirty(fork.id);setChats(prev=>[fork,...prev]);setActiveId(fork.id);setInput("");setFiles([]);setEditingMessageId(null);setArchiveView(false);setNotice("Sohbetin bağımsız bir dalı oluşturuldu.");
            }}
            onFeedback={(message,vote)=>{
              if(!activeChat||busy)return;
              updateChat(activeChat.id,c=>({...c,updatedAt:Date.now(),messages:c.messages.map(m=>m.id===message.id?{...m,feedback:m.feedback===vote?undefined:vote}:m)}));
            }}
            onOpenCanvas={openMessageCanvas}
          />

          <Composer
            input={input}
            onInputChange={setInput}
            onSubmit={submitComposer}
            imageEnabled={Boolean(userId&&imageStudioAccountId===userId)}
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
            onFilesSelected={(list) => void handleFiles(list)}
            fileRef={fileRef}
            textareaRef={textareaRef}
            isRecording={isRecording}
            onToggleDictate={toggleDictate}
            deepThinking={prefs.thinkingMode === "deep"}
            onToggleDeepThinking={() => setPrefs((p) => ({
              ...p,
              thinkingMode: p.thinkingMode === "deep" ? "balanced" : "deep",
            }))}
            codeExecution={prefs.codeExecution}
            onToggleCodeExecution={() =>
              setPrefs((p) => ({ ...p, codeExecution: !p.codeExecution }))
            }
            onOpenLiveVoice={() => { if(!prefsLoaded)return;if(!normalizeChatSpendingPreference(prefs.chatSpendingPreference)){setShowSpendingChoice(true);return;}cancelDictation(); setLiveVoiceOpen(true); }}
            isGroqProvider={isGroqProvider}
            onEnhancePrompt={() => setInput(buildEnhancedPrompt(input))}
            modelLabel={effectiveModelId}
            extraCredit={canUseExtra ? {checked:extraAccount===userId,onChange:(checked:boolean)=>setExtraAccount(checked?userId:"")} : undefined}
          />
          {brandHome&&!canvasDoc&&<NexusHomeActions imageEnabled={Boolean(userId&&imageStudioAccountId===userId)} imageReservation={imageReservation} onPrompt={starter} onFile={()=>fileRef.current?.click()}/>}
          <NexusMobileNav historyOpen={mobileMenu} busy={busy} onHistory={()=>setMobileMenu(v=>!v)} onNew={()=>{setSearch("");setMobileMenu(false);createChat();}} onAccount={()=>{setMobileMenu(false);setSettingsTab("account");setShowSettings(true);}}/>
        </section>


        {canvasDoc && (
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
          isGroqProvider={isGroqProvider}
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
            const fresh = newChat();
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
