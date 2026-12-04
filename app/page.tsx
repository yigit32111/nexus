"use client";
import {addMemoryRecord} from "../lib/workspace/memory-records";
import {imageAssetId,imageAssetUrl} from "../lib/providers/image-assets";
import {initializeCanvasVersions,canvasHasUnsavedChanges} from "../lib/workspace/canvas-versions";
import {readCanvasDraft,writeCanvasDraft} from "../lib/workspace/canvas-draft";
import {normalizeAppearance} from "../lib/core/appearance";
import {imageErrorMessage} from "../lib/providers/image-errors";

import {canContinue,CONTINUATION_PROMPT} from "../lib/chat/completion-state";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { Sparkles, Upload } from "lucide-react";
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
  VISION_ID_RE,
  buildEnhancedPrompt,
  detectMemoryCandidates,
  fileToDataUrl,
  newChat,
  safeMessageList,
  titleFrom,
  uid,
} from "../lib/nexus-utils";
import { speechError, speechText, type VoiceLanguage } from "../lib/core/speech";
import {withoutInlineWebCitations} from "../lib/core/inline-web-citations";
import {sanitizeWebSources} from "../lib/core/web-source";
import { Sidebar } from "../components/Sidebar";
import { TopBar } from "../components/TopBar";
import { MessageList } from "../components/MessageList";
import {createStreamBatcher} from "../lib/core/stream-batcher";
import {newChatResponseState,consumeChatResponse} from "../lib/chat/response-transport";
import {CHAT_CLOUD_FIELDS,readCloudChatHistory,writeCloudChat,type CloudChat} from "../lib/chat/cloud-history";
import { Composer } from "../components/Composer";



import { LiveVoiceModal } from "../components/LiveVoiceModal";
import { NexusSplash } from "../components/NexusBrand";
import {NexusHomeActions} from "../components/NexusHomeActions";
import {NexusMobileNav} from "../components/NexusMobileNav";

const CHAT_KEY = "nexus_chats_v3";
const draftKey = (accountId: string) => `${CHAT_KEY}_${accountId}_drafts`;

function readStoredChats(storage: "localStorage" | "sessionStorage", key: string): Chat[] {
  try {
    const rows = JSON.parse(window[storage].getItem(key) ?? "[]");
    if (!Array.isArray(rows)) return [];
    return rows.filter(row => row && typeof row === "object").map(row => ({
      id: String(row.id || uid()),
      title: String(row.title || "Yeni sohbet"),
      messages: safeMessageList(row.messages),
      updatedAt: Number(row.updatedAt) || Date.now(),
      cloudVersion: typeof row.cloudVersion === "string" || row.cloudVersion === null ? row.cloudVersion : undefined,
      localReason: row.localReason === "conflict" || row.localReason === "recovered" ? row.localReason : undefined,
      pinned: Boolean(row.pinned),
      archived: Boolean(row.archived),
      gemId: typeof row.gemId === "string" ? row.gemId : undefined,
      projectId: typeof row.projectId === "string" ? row.projectId : undefined,
    }));
  } catch {
    return [];
  }
}

function storeChatDrafts(accountId: string, drafts: ReadonlyMap<string, Chat>) {
  try {
    if (drafts.size) sessionStorage.setItem(draftKey(accountId), JSON.stringify([...drafts.values()]));
    else sessionStorage.removeItem(draftKey(accountId));
    return true;
  } catch {
    return false;
  }
}

function sameLocalDraft(left: Chat, right: Chat) {
  return left === right || (left.title === right.title && left.messages === right.messages &&
    left.updatedAt === right.updatedAt && left.pinned === right.pinned && left.archived === right.archived &&
    left.projectId === right.projectId && left.gemId === right.gemId && left.localReason === right.localReason);
}

const CanvasPanel=dynamic(()=>import("../components/CanvasPanel").then(m=>m.CanvasPanel),{ssr:false});
const GemModal=dynamic(()=>import("../components/GemModal").then(m=>m.GemModal),{ssr:false});
const SettingsModal=dynamic(()=>import("../components/SettingsModal").then(m=>m.SettingsModal),{ssr:false});

function readCloudChat(row: CloudChat, gemId?: string): Chat {
  return {
    id: row.id,
    title: row.title || "Yeni sohbet",
    messages: safeMessageList(row.messages),
    updatedAt: row.updated_at ? new Date(row.updated_at).getTime() : 0,
    cloudVersion: row.updated_at,
    pinned: Boolean(row.pinned),
    archived: Boolean(row.archived),
    gemId,
    projectId: row.project_id ?? undefined,
  };
}
const PREF_KEY = "nexus_prefs_v3";

export default function Home() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [userId, setUserId] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [syncStatus, setSyncStatus] = useState("Bağlanıyor");

  const [chats, setChats] = useState<Chat[]>([]);
  const [activeId, setActiveId] = useState("");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [search, setSearch] = useState("");
  const [archiveView, setArchiveView] = useState(false);

  const [showSettings, setShowSettings] = useState(false);
  const [settingsTab, setSettingsTab] = useState<
    "general" | "gems" | "memory" | "analytics" | "account" | "system"
  >("general");

  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [prefsLoaded, setPrefsLoaded] = useState(false);

  const [models, setModels] = useState<ModelInfo[]>([]);
  const [modelsError, setModelsError] = useState("");
  const [provider, setProvider] = useState("AI SAĞLAYICISI");
  const [configured, setConfigured] = useState(false);
  const [adminAccountId, setAdminAccountId] = useState("");
  const [imageStudioAccountId,setImageStudioAccountId]=useState("");
  const [imageHistoryAccountId,setImageHistoryAccountId]=useState("");
  const [canvasCloudAccountId,setCanvasCloudAccountId]=useState("");
  const [imageMode,setImageMode]=useState(false);
  const [imageReservation,setImageReservation]=useState("$0.25");
  const imagePreviewsRef=useRef<{accountId:string;chatId:string;messageId:string;url:string}[]>([]);
  const [imagePreviews,setImagePreviews]=useState<typeof imagePreviewsRef.current>([]);
  useEffect(()=>()=>{for(const preview of imagePreviewsRef.current)URL.revokeObjectURL(preview.url);imagePreviewsRef.current=[];},[]);
  const [planStatus, setPlanStatus] = useState<{accountId:string;plan:"free"|"pro";hasExtraCredits:boolean}|null>(null);
  const [projects, setProjects] = useState<{id:string;name:string}[]>([]);
  const [projectFilter, setProjectFilter] = useState("");

  const [files, setFiles] = useState<UploadAttachment[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [notice, setNotice] = useState("");
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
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
  const recognitionRef = useRef<any>(null);
  const chatWrites = useRef(Promise.resolve());
  const pendingCloudWrites = useRef(0);
  const pendingChatDrafts = useRef(new Map<string, Chat>());
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const historyIncomplete = useRef(false);
  const chatWriteVersions = useRef(new Map<string, { previous: string | null | undefined; saved: string }>());
  const chatWriteConflicts = useRef(new Set<string>());
  const removedIds = useRef(new Set<string>());
  const dirtyChatIdsRef = useRef<Set<string>>(new Set());

  const activeChat = chats.find((c) => c.id === activeId) || null;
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
      setLoading(true);
      setUserId("");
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

      const stored = new Map(readStoredChats("localStorage", `${CHAT_KEY}_${id}`).map(chat => [chat.id, chat]));
      const drafts = new Map(readStoredChats("sessionStorage", draftKey(id)).map(chat => [chat.id, chat]));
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
        savedPrefs = JSON.parse(localStorage.getItem(`${PREF_KEY}_${id}`) || "{}");
      } catch {
        savedPrefs = {};
      }

      if(!projectResult.error)setProjects(projectResult.data||[]);

      const source =
        cloudPrefsResult.data?.prefs && typeof cloudPrefsResult.data.prefs === "object"
          ? cloudPrefsResult.data.prefs
          : savedPrefs;

      const hydrated: Prefs = {
        ...DEFAULT_PREFS,
        ...source,
        memoryItems: Array.isArray(source.memoryItems) ? source.memoryItems.slice(0, 100) : [],
        gems: Array.isArray(source.gems) ? source.gems.slice(0, 30) : [],
        usageStats: source.usageStats ? { ...EMPTY_USAGE_STATS, ...source.usageStats } : EMPTY_USAGE_STATS,
        theme: source.theme === "light" ? "light" : "dark",
        appearance:normalizeAppearance(source.appearance),
      };
      setPrefs(hydrated);
      setPrefsLoaded(true);

      if (statusResponse?.ok) {
        const s = await statusResponse.json();
        if (signal.aborted) return;
        setProvider(String(s.provider || "AI"));
        setConfigured(Boolean(s.configured));
        setAdminAccountId(s.isAdmin === true ? String(s.accountId || "") : "");
        setImageStudioAccountId(s.imageStudioEnabled===true&&s.accountId===id?id:"");
        setImageHistoryAccountId(s.imageHistoryEnabled===true&&s.accountId===id?id:"");
        setCanvasCloudAccountId(s.canvasCloudEnabled===true&&s.accountId===id?id:"");
        setImageReservation(s.imageQuotaDisabled===true?"":s.imageGenerationReservation===100000?"$0.10":"$0.25");
        setPlanStatus(typeof s.accountId === "string" && (s.plan === "pro" || s.plan === "free")
          ? {accountId: s.accountId, plan: s.plan, hasExtraCredits:s.wallet?.pro===true && Number(s.wallet?.extra)>0} : null);
        if (!hydrated.model && s.model) setPrefs((p) => ({ ...p, model: String(s.model) }));
      }
      if (modelResponse?.ok) {
        const m = await modelResponse.json();
        if (signal.aborted) return;
        if (m.accountId === id) {
          setPlanStatus(m.plan === "pro" || m.plan === "free"
            ? {accountId:id,plan:m.plan,hasExtraCredits:m.hasExtraCredits===true} : null);
        }
        setModels(Array.isArray(m.models) ? m.models : []);
        setModelsError(m.note || "");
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
  }, [router, supabase]);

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
      localStorage.setItem(`${CHAT_KEY}_${userId}`, JSON.stringify(chats));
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
      localStorage.setItem(`${PREF_KEY}_${userId}`, JSON.stringify(prefs));
    } catch {
      /* ignore */
    }
    const timer = window.setTimeout(async () => {
      const { error } = await supabase
        .from("nexus_user_settings")
        .upsert(
          { user_id: userId, prefs, updated_at: new Date().toISOString() },
          { onConflict: "user_id" }
        );
      setSyncStatus(error ? "Hafıza yerel olarak kaydedildi" : "Hafıza ve ayarlar kaydedildi");
    }, 650);
    return () => window.clearTimeout(timer);
  }, [prefs, prefsLoaded, userId, loading, supabase]);

  useEffect(() => {
    if (!userId || loading || chats.length === 0 || busy) return;
    const timer = window.setTimeout(async () => {
      const dirtyIds = dirtyChatIdsRef.current;
      if (!dirtyIds.size) return;

      const rows = chats
        .filter((c) => dirtyIds.has(c.id) && !c.localReason)
        .map((c) => ({
          snapshot: c,
          expected: c.cloudVersion,
          values: {
            id: c.id,
            user_id: userId,
            title: c.title.slice(0, 100),
            messages: c.messages,
            pinned: Boolean(c.pinned),
            archived: Boolean(c.archived),
            project_id: c.projectId || null,
            updated_at: new Date(c.updatedAt || Date.now()).toISOString(),
          },
        }));

      dirtyChatIdsRef.current.clear();
      if (!rows.length) return;

      pendingCloudWrites.current++;
      chatWrites.current = chatWrites.current.then(async () => {
        let saved = false;
        let failed = false;
        let conflicted = false;
        for (const { snapshot, expected, values } of rows) {
          const { id } = values;
          if (removedIds.current.has(id) || chatWriteConflicts.current.has(id)) continue;
          const acknowledged = chatWriteVersions.current.get(id);
          const version = acknowledged && acknowledged.previous === expected ? acknowledged.saved : expected;
          const result = await writeCloudChat(supabase, values, version).catch(() => ({ status: "error" } as const));
          if (removedIds.current.has(id)) continue;
          if (result.status === "saved") {
            chatWriteVersions.current.set(id, { previous: expected, saved: result.version });
            const drafts = pendingChatDrafts.current;
            const pending = drafts.get(id);
            if (pending && sameLocalDraft(pending, snapshot)) drafts.delete(id);
            else if (pending) drafts.set(id, { ...pending, cloudVersion: result.version });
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
    let refreshing = false;

    async function refreshChats() {
      if (document.visibilityState !== "visible" || refreshing || pendingCloudWrites.current) return;
      refreshing = true;
      try {
        let data: CloudChat[] | null;
        if (historyIncomplete.current) {
          const result = await readCloudChatHistory(supabase, userId, controller.signal);
          if (!result.complete || controller.signal.aborted || pendingCloudWrites.current) return;
          data = result.data;
          historyIncomplete.current = false;
          setSyncStatus("Buluttan yüklendi");
        } else {
          const result = await supabase.from("nexus_chats")
            .select(CHAT_CLOUD_FIELDS).eq("user_id", userId)
            .order("updated_at", { ascending: false })
            .abortSignal(controller.signal);
          if (result.error || controller.signal.aborted || pendingCloudWrites.current) return;
          data = result.data;
        }
        if (!data) return;
        setChats((current) => {
          const merged = new Map(current.map((chat) => [chat.id, chat]));
          let changed = false;
          for (const row of data) {
            if (row.user_id !== userId || removedIds.current.has(row.id) || dirtyChatIdsRef.current.has(row.id) || chatWriteConflicts.current.has(row.id)) continue;
            const local = merged.get(row.id);
            const remote = readCloudChat(row, local?.gemId);
            if (local && remote.updatedAt <= local.updatedAt) continue;
            merged.set(row.id, remote);
            changed = true;
          }
          return changed ? [...merged.values()].sort((a, b) => b.updatedAt - a.updatedAt) : current;
        });
      } finally {
        refreshing = false;
      }
    }

    const refresh = () => { void refreshChats().catch(() => {}); };
    const interval = window.setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [userId, loading, busy, supabase]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [activeChat?.messages.length, busy, streamingMessageId]);

  const markDirty = useCallback((id: string) => {
    dirtyChatIdsRef.current.add(id);
  }, []);

  const createChat = useCallback(
    (gemId?: string) => {
      const c = newChat(gemId);
      markDirty(c.id);
      setChats((prev) => [c, ...prev]);
      setActiveId(c.id);
      setInput("");
      setFiles([]);
      setImageMode(false);
      setEditingMessageId(null);
      setArchiveView(false);
      if (window.innerWidth < 820) {
        setSidebarOpen(false);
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
    if (!list?.length) return;
    const chosen = Array.from(list);
    if (files.length + chosen.length > MAX_FILES) {
      setNotice(`Bir mesajda en fazla ${MAX_FILES} dosya ekleyebilirsin.`);
      return;
    }
    const added: UploadAttachment[] = [];
    for (const file of chosen) {
      if (!ALLOWED_TYPES.includes(file.type)) {
        setNotice(`${file.name}: Bu dosya türü desteklenmiyor.`);
        continue;
      }
      const image = file.type.startsWith("image/");
      const limit = image ? 5 : file.type === "application/pdf" ? 8 : 2;
      if (file.size > limit * 1024 * 1024) {
        setNotice(`${file.name}: En fazla ${limit} MB olabilir.`);
        continue;
      }
      try {
        added.push({
          name: file.name,
          type: file.type,
          size: file.size,
          dataUrl: await fileToDataUrl(file),
        });
      } catch {
        setNotice(`${file.name}: Dosya okunamadı.`);
      }
    }
    if (added.length) {
      setFiles((prev) => [...prev, ...added]);
      setNotice("");
    }
    if (fileRef.current) fileRef.current.value = "";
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
    opts?: { regenerateFrom?: Message[]; editIndex?: number; liveVoice?: boolean; voiceLanguage?: VoiceLanguage; signal?: AbortSignal; quickRefine?: boolean; continuationModel?:string }
  ): Promise<string> {
    const rawContent = (text ?? input).trim();
    if ((!rawContent && !files.length && !opts?.regenerateFrom) || busy || abortRef.current || !activeChat || opts?.signal?.aborted) return "";

    const targetChatId = activeChat.id;
    if (/^\/(?:ciz|çiz|imagine|image)(?:\s|$)/i.test(rawContent)) {
      setNotice("Görsel oluşturmak için sohbet kutusundaki Görsel üret düğmesini kullan.");
      return "";
    }

    const requestModel=opts?.continuationModel||effectiveModelId;
    const requestModelInfo=models.find(m=>m.id===requestModel);
    const selectedFiles = [...files];
    const meta = selectedFiles.map(({ name, type, size }) => ({ name, type, size }));
    const baseMessages = opts?.regenerateFrom || activeChat.messages;

    let outgoing: Message[];
    if (opts?.regenerateFrom) {
      outgoing = baseMessages;
    } else if (opts?.editIndex !== undefined) {
      outgoing = [
        ...baseMessages.slice(0, opts.editIndex),
        { id: uid(), role: "user", content: rawContent, createdAt: Date.now(), attachments: meta },
      ];
    } else {
      outgoing = [
        ...baseMessages,
        {
          id: uid(),
          role: "user",
          content: rawContent || "Eklediğim dosyaları incele ve açıkla.",
          createdAt: Date.now(),
          attachments: meta,
        },
      ];
    }

    const userText = rawContent || "Eklediğim dosyaları incele ve açıkla.";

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
    setInput("");
    setFiles([]);
    setEditingMessageId(null);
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
      const patch={content:state.content,reasoning:state.reasoning,
        ragSources:state.ragSources.length?state.ragSources:undefined,
        webSources:state.webSources.length?state.webSources:undefined,modelId:state.model,metrics:state.metrics};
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
          messages: outgoing.filter(m=>m.role==="user"||(m.id!=="intro"&&m.content.replace(/[\u200B-\u200D\uFEFF]/g,"").trim().length>0)).slice(-50).map((m) => ({ role: m.role, content: m.content })),
          memory: prefs.cloudMemory!==true && prefs.memoryMode !== "off" && !activeChat.projectId ? approvedMemory.map((m) => `• [${m.category}] ${m.text}`).join("\n") : "",
          projectId: activeChat.projectId,
          chatId: activeChat.id,
          model: requestModel || undefined,
          useExtra: Boolean(requestModelInfo&&!requestModelInfo.free&&planStatus?.accountId===userId&&planStatus.hasExtraCredits&&extraAccount===userId),
          modelSupportsVision:
            requestModelInfo?.vision === true || VISION_ID_RE.test(requestModel),
          modelSupportsTemperature: supportsTemp,
          preferences: {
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
            webSearch: !opts?.quickRefine && prefs.webSearch === true,
             webAccess: prefs.webAccess!==false,
             skipResponseCache: Boolean(opts?.regenerateFrom || opts?.quickRefine),
            codeExecution: false,
            liveVoice: opts?.liveVoice === true,
            voiceLanguage: opts?.liveVoice ? opts.voiceLanguage : undefined,
          },
          attachments: selectedFiles,
        }),
      });

      await consumeChatResponse(res,state,{
        onUpdate:()=>batcher.push(),
        onNotice:setNotice,
        onUsage:(model,metrics)=>recordUsage(model||requestModel||"default",metrics.promptTokens,metrics.completionTokens),
      });
      if(state.completionStatus==="interrupted"&&state.content.trim())setNotice("Yanıt kesildi. Alınan bölüm korundu.");
      batcher.cancel(); // final update carries every received chunk and metadata
      if (!state.content.trim()) {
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
                content: state.content,
                reasoning: state.reasoning,
                ragSources: state.ragSources.length ? state.ragSources : undefined,
                            webSources: state.webSources.length ? state.webSources : undefined,
                            modelId: state.model,
                            completionStatus:state.completionStatus,
                            metrics:state.metrics,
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

      return state.content;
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

  async function generateChatImage(){
    if(!userId||imageStudioAccountId!==userId||busy||abortRef.current||!activeChat)return;
    const prompt=input.trim();
    if(!prompt){setImageMode(true);textareaRef.current?.focus();return;}
    if(prompt.length>800){setNotice("Görsel açıklaması en fazla 800 karakter olabilir.");return;}
    if(files.length||editingMessageId){setNotice("Yeni görsel oluşturmak için dosyaları kaldır ve mesaj düzenlemesini bitir.");return;}
    const targetChatId=activeChat.id,accountId=userId,assistantId=uid();
    const controller=new AbortController();
    abortRef.current=controller;
    setBusy(true);setStreamingMessageId(assistantId);setNotice("");setInput("");setImageMode(false);
    patchMessages(targetChatId,[...activeChat.messages,
      {id:uid(),role:"user",content:prompt,createdAt:Date.now()},
      {id:assistantId,role:"assistant",content:"Görsel oluşturuluyor…",createdAt:Date.now()}]);
    function finish(content:string,assetId?:string){
      updateChat(targetChatId,c=>({...c,title:c.title==="Yeni sohbet"?titleFrom(prompt):c.title,updatedAt:Date.now(),
        messages:c.messages.map(m=>m.id===assistantId?{...m,content,imageAssetId:assetId}:m)}));
    }
    try{
      const response=await fetch("/api/image/generate",{method:"POST",headers:{"Content-Type":"application/json","X-Nexus-Persist-Image":"true","X-Nexus-Image-Account":accountId},
        body:JSON.stringify({prompt,size:"1024x1024"}),cache:"no-store",signal:controller.signal});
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
      finish(assetId?"Görsel oluşturuldu ve kaydedildi.":"Görsel oluşturuldu. Bu oturumda görüntülenebilir; saklamak için indir.",assetId);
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

  function submitComposer() {
    if(imageMode){void generateChatImage();return;}
    if (editingMessageId && activeChat) {
      const idx = activeChat.messages.findIndex((m) => m.id === editingMessageId);
      if (idx >= 0) {
        void send(undefined, { editIndex: idx });
        return;
      }
    }
    void send();
  }

  useEffect(() => () => {
    const rec = recognitionRef.current;
    if (rec) { rec.onend = rec.onresult = rec.onerror = null; rec.abort(); }
  }, []);

  function toggleDictate() {
    const w = window as any;
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      return;
    }
    const Speech = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Speech) {
      textareaRef.current?.focus();
      setNotice("Bu tarayıcıda klavyenin mikrofon tuşunu kullanarak yazdırabilirsin.");
      return;
    }
    try {
      const rec = new Speech();
      const prefix = input.trimEnd();
      rec.lang = "tr-TR";
      rec.interimResults = true;
      recognitionRef.current = rec;
      setNotice("");
      rec.onstart = () => setIsRecording(true);
      rec.onresult = (event: any) => setInput([prefix, speechText(event.results)].filter(Boolean).join(" "));
      rec.onerror = (event: any) => { setIsRecording(false); setNotice(speechError(event.error)); };
      rec.onend = () => { setIsRecording(false); recognitionRef.current = null; };
      rec.start();
    } catch (error) {
      recognitionRef.current = null;
      setIsRecording(false);
      setNotice(speechError(error instanceof Error ? error.name : ""));
    }
  }

  if (loading || !userId) {
    return <NexusSplash />;
  }

  const appearance=normalizeAppearance(prefs.appearance);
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
      {isDragging && (
        <div className="drag-overlay">
          <div className="drag-overlay-card">
            <Upload size={28} />
            <b>Dosyaları buraya bırak</b>
            <span>PDF, TXT, PNG, JPG veya WEBP ekleyebilirsin</span>
          </div>
        </div>
      )}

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
          setActiveId(id);
          setImageMode(false);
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
            const { error } = await supabase.from("nexus_chats").delete().eq("id", id).eq("user_id", userId);
            if (error) {
              removedIds.current.delete(id);
              const original = chats.find(c => c.id === id);
              if (draft) {
                pendingChatDrafts.current.set(id, draft);
                storeChatDrafts(userId, pendingChatDrafts.current);
              }
              if (original) setChats(current => current.some(c => c.id === id) ? current : [...current, original]);
              setNotice("Sohbet buluttan silinemedi. Tekrar deneyebilirsin.");
            }
          });
          const remaining = chats.filter(c => !removedIds.current.has(c.id));
          const visible = visibleChats.find(c => !removedIds.current.has(c.id));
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

      <div className="workspace-split">
        <section className={`main-area${brandHome&&!canvasDoc?" brand-home nexus-gold-atmosphere":""}`}>
          <TopBar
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
                if (data.accountId !== userId) throw new Error("Hesap durumu doğrulanamadı. Sayfayı yenile.");
                setPlanStatus(data.plan === "pro" || data.plan === "free"
                  ? {accountId:userId,plan:data.plan,hasExtraCredits:data.hasExtraCredits===true} : null);
                setModels(Array.isArray(data.models) ? data.models : []);
                setModelsError(data.note || "");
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
            onExportChat={() => {
              if (!activeChat) return;
              const md = activeChat.messages
                .map((m) => `## ${m.role === "user" ? "Sen" : "NEXUS"}\n\n${m.role==="assistant"?withoutInlineWebCitations(m.content,sanitizeWebSources(m.webSources).length):m.content}${m.webSources?.length?"\n\n### Web kaynakları\n"+sanitizeWebSources(m.webSources).map((s,i)=>`[${i+1}] ${s.title} — ${s.url}`).join("\n"):""}`)
                .join("\n\n---\n\n");
              const blob = new Blob([md], { type: "text/plain;charset=utf-8" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = "nexus-sohbet.md";
              a.click();
              URL.revokeObjectURL(url);
            }}
            onMenuToggle={() => {
              if (window.innerWidth <= 820) setMobileMenu((v) => !v);
              else setSidebarOpen((v) => !v);
            }}
          />

          {projects.length > 0 && <div className="project-tools">
            {projects.length > 0 && <select aria-label="Sohbet proje filtresi" value={projectFilter} onChange={e=>setProjectFilter(e.target.value)}><option value="">Tüm sohbetler</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>}
            {projects.length > 0 && activeChat&&<select aria-label="Aktif sohbetin projesi" disabled={busy} value={activeChat.projectId||""} onChange={e=>{const projectId=e.target.value;updateChat(activeChat.id,c=>({...c,projectId:projectId||undefined,updatedAt:Date.now()}))}}><option value="">Projeye bağla</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>}
          </div>}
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
              void navigator.clipboard.writeText(t);
              setNotice("Panoya kopyalandı.");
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
              markDirty(fork.id);setChats(prev=>[fork,...prev]);setActiveId(fork.id);setInput("");setFiles([]);setEditingMessageId(null);setArchiveView(false);setNotice("Sohbetin bağımsız bir dalı oluşturuldu.");
            }}
            onFeedback={(message,vote)=>{
              if(!activeChat||busy)return;
              updateChat(activeChat.id,c=>({...c,updatedAt:Date.now(),messages:c.messages.map(m=>m.id===message.id?{...m,feedback:m.feedback===vote?undefined:vote}:m)}));
            }}
            onOpenCanvas={openMessageCanvas}
          />

          <Composer
            accountId={userId}
            input={input}
            onInputChange={setInput}
            onSubmit={submitComposer}
            imageEnabled={Boolean(userId&&imageStudioAccountId===userId)}
            imageMode={imageMode}
            imageReservation={imageReservation}
            onGenerateImage={()=>void generateChatImage()}
            onCancelImage={()=>setImageMode(false)}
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
            webSearch={prefs.webAccess!==false && prefs.webSearch === true}
            onToggleWebSearch={() => setPrefs(p=>({...p,webAccess:true,webSearch:p.webAccess===false||p.webSearch!==true}))}
            deepThinking={prefs.thinkingMode === "deep"}
            onToggleDeepThinking={() => setPrefs((p) => ({
              ...p,
              thinkingMode: p.thinkingMode === "deep" ? "balanced" : "deep",
            }))}
            codeExecution={prefs.codeExecution}
            onToggleCodeExecution={() =>
              setPrefs((p) => ({ ...p, codeExecution: !p.codeExecution }))
            }
            onOpenLiveVoice={() => { recognitionRef.current?.abort(); setLiveVoiceOpen(true); }}
            isGroqProvider={isGroqProvider}
            onEnhancePrompt={() => setInput(buildEnhancedPrompt(input))}
            modelLabel={effectiveModelId}
            extraCredit={canUseExtra ? {checked:extraAccount===userId,onChange:(checked:boolean)=>setExtraAccount(checked?userId:"")} : undefined}
          />
          {brandHome&&!canvasDoc&&<NexusHomeActions imageEnabled={Boolean(userId&&imageStudioAccountId===userId)} imageReservation={imageReservation} onGenerateImage={()=>void generateChatImage()} onPrompt={starter} onFile={()=>fileRef.current?.click()}/>}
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
        onSendVoiceMessage={(transcript, voiceLanguage, signal) => send(transcript, { liveVoice: true, voiceLanguage, signal })}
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
          onExportAll={() => {
            const backup = { app: "NEXUS AI", version: "6.5.0", accountId: userId, chats, prefs };
            const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = "nexus-6.1-yedek.json";
            a.click();
            URL.revokeObjectURL(url);
          }}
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
            const {error} = await supabase.from("nexus_chats").delete().eq("user_id", userId);
            if(error){
              chats.forEach(c=>removedIds.current.delete(c.id));
              for (const [id,draft] of drafts) pendingChatDrafts.current.set(id,draft);
              storeChatDrafts(userId, pendingChatDrafts.current);
              setNotice("Sohbetler silinemedi.");
              return;
            }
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

