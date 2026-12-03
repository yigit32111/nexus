"use client";

import {canContinue,CONTINUATION_PROMPT,sanitizeCompletionStatus,transportCompletionStatus,type CompletionStatus} from "../lib/chat/completion-state";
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
  RagSource,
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
import { speechError, speechText } from "../lib/core/speech";
import {sanitizeMetrics,type ResponseMetrics} from "../lib/core/response-metrics";
import {withoutInlineWebCitations} from "../lib/core/inline-web-citations";
import {sanitizeWebSources,type WebSource} from "../lib/core/web-source";
import { Sidebar } from "../components/Sidebar";
import { TopBar } from "../components/TopBar";
import { MessageList } from "../components/MessageList";
import {createStreamBatcher} from "../lib/core/stream-batcher";
import {readSseData} from "../lib/core/sse-data";
import { Composer } from "../components/Composer";



import { LiveVoiceModal } from "../components/LiveVoiceModal";
import { NexusSplash } from "../components/NexusBrand";
import {NexusHomeActions,NexusHomeRail} from "../components/NexusHomeActions";
import {NexusMobileNav} from "../components/NexusMobileNav";

const CHAT_KEY = "nexus_chats_v3";
const CHAT_CLOUD_FIELDS = "id,user_id,title,messages,updated_at,pinned,archived,project_id";

type CloudChat = {
  id: string;
  user_id: string;
  title: string | null;
  messages: unknown;
  updated_at: string | null;
  pinned: boolean;
  archived: boolean;
  project_id: string | null;
};

const CanvasPanel=dynamic(()=>import("../components/CanvasPanel").then(m=>m.CanvasPanel),{ssr:false});
const GemModal=dynamic(()=>import("../components/GemModal").then(m=>m.GemModal),{ssr:false});
const SettingsModal=dynamic(()=>import("../components/SettingsModal").then(m=>m.SettingsModal),{ssr:false});

function readCloudChat(row: CloudChat, gemId?: string): Chat {
  return {
    id: row.id,
    title: row.title || "Yeni sohbet",
    messages: safeMessageList(row.messages),
    updatedAt: row.updated_at ? new Date(row.updated_at).getTime() : 0,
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
    let cancelled = false;
    let verifiedAccountId: string | undefined;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancelled || event === "INITIAL_SESSION") return;
      if (event !== "SIGNED_OUT" && (!verifiedAccountId || session?.user.id === verifiedAccountId)) return;
      cancelled = true;
      abortRef.current?.abort();
      setLoading(true);
      setUserId("");
      for(const preview of imagePreviewsRef.current)URL.revokeObjectURL(preview.url);
      imagePreviewsRef.current=[];setImagePreviews([]);
      setChats([]);
      window.location.replace(session ? "/" : "/login");
    });
    async function init() {
      const { data, error } = await supabase.auth.getUser();
      if (cancelled) return;
      if (error || !data.user) {
        router.replace("/login");
        setLoading(false);
        return;
      }
      const id = data.user.id;
      verifiedAccountId = id;
      setUserId(id);
      setEmail(data.user.email || "");
      setSyncStatus("Bulut verileri yükleniyor");

      const cloudChatResult = await supabase
        .from("nexus_chats")
        .select(CHAT_CLOUD_FIELDS)
        .eq("user_id", id)
        .order("updated_at", { ascending: false });
      if (cancelled) return;

      let localChats: Chat[] = [];
      try {
        const saved = localStorage.getItem(`${CHAT_KEY}_${id}`);
        const json = saved ? JSON.parse(saved) : [];
        if (Array.isArray(json)) {
          localChats = json.map((c: any) => ({
            id: String(c.id || uid()),
            title: String(c.title || "Yeni sohbet"),
            messages: safeMessageList(c.messages),
            updatedAt: Number(c.updatedAt) || Date.now(),
            pinned: Boolean(c.pinned),
            archived: Boolean(c.archived),
            gemId: typeof c.gemId === "string" ? c.gemId : undefined,
            projectId: typeof c.projectId === "string" ? c.projectId : undefined,
          }));
        }
      } catch {
        localChats = [];
      }

      let loadedChats: Chat[] = [];
      if (!cloudChatResult.error && Array.isArray(cloudChatResult.data) && cloudChatResult.data.length) {
        const localGemMap = new Map(localChats.map((lc) => [lc.id, lc.gemId]));
        loadedChats = cloudChatResult.data.filter(row => row.user_id === id)
          .map(row => readCloudChat(row, localGemMap.get(row.id)));
        setSyncStatus("Buluttan yüklendi");
      } else if (cloudChatResult.error && localChats.length) {
        loadedChats = localChats;
        setSyncStatus("Yerel yedekten yüklendi");
      } else {
        loadedChats = [newChat()];
        setSyncStatus("Hazır");
      }

      if (cancelled) return;
      if (!loadedChats.some(c => !c.archived)) loadedChats.unshift(newChat());
      setChats(loadedChats);
      setActiveId(loadedChats.find(c => !c.archived)!.id);

      let savedPrefs: any = {};
      try {
        savedPrefs = JSON.parse(localStorage.getItem(`${PREF_KEY}_${id}`) || "{}");
      } catch {
        savedPrefs = {};
      }

      const projectResult = await supabase.from("nexus_projects").select("id,name").eq("user_id",id).order("created_at",{ascending:false}).limit(100);
      if(cancelled)return;
      if(!projectResult.error)setProjects(projectResult.data||[]);
      const cloudPrefsResult = await supabase
        .from("nexus_user_settings")
        .select("prefs")
        .eq("user_id", id)
        .maybeSingle();
      if (cancelled) return;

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
      };
      setPrefs(hydrated);
      setPrefsLoaded(true);

      const [statusResponse, modelResponse] = await Promise.all([
        fetch("/api/status", { cache: "no-store" }).catch(() => null),
        fetch("/api/models", { cache: "no-store" }).catch(() => null),
      ]);
      if (cancelled) return;

      if (statusResponse?.ok) {
        const s = await statusResponse.json();
        setProvider(String(s.provider || "AI"));
        setConfigured(Boolean(s.configured));
        setAdminAccountId(s.isAdmin === true ? String(s.accountId || "") : "");
        setImageStudioAccountId(s.imageStudioEnabled===true&&s.accountId===id?id:"");
        setImageReservation(s.imageQuotaDisabled===true?"":s.imageGenerationReservation===100000?"$0.10":"$0.25");
        setPlanStatus(typeof s.accountId === "string" && (s.plan === "pro" || s.plan === "free")
          ? {accountId: s.accountId, plan: s.plan, hasExtraCredits:s.wallet?.pro===true && Number(s.wallet?.extra)>0} : null);
        if (!hydrated.model && s.model) setPrefs((p) => ({ ...p, model: String(s.model) }));
      }
      if (modelResponse?.ok) {
        const m = await modelResponse.json();
        if (cancelled) return;
        if (m.accountId === id) {
          setPlanStatus(m.plan === "pro" || m.plan === "free"
            ? {accountId:id,plan:m.plan,hasExtraCredits:m.hasExtraCredits===true} : null);
        }
        setModels(Array.isArray(m.models) ? m.models : []);
        setModelsError(m.note || "");
      } else if (modelResponse) {
        const m = await modelResponse.json().catch(() => ({}));
        setModelsError(m.error || "Model listesi alınamadı.");
      }
      setLoading(false);
    }

    init().catch(() => {
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [router, supabase]);

  useEffect(() => {
    if (!userId || loading) return;
    try {
      localStorage.setItem(`${CHAT_KEY}_${userId}`, JSON.stringify(chats));
    } catch {
      /* ignore */
    }
  }, [chats, userId, loading]);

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
      const dirtyIds = Array.from(dirtyChatIdsRef.current);
      if (!dirtyIds.length) return;

      const rows = chats
        .filter((c) => dirtyIds.includes(c.id))
        .map((c) => ({
          id: c.id,
          user_id: userId,
          title: c.title.slice(0, 100),
          messages: c.messages,
          pinned: Boolean(c.pinned),
          archived: Boolean(c.archived),
          project_id: c.projectId || null,
          updated_at: new Date(c.updatedAt || Date.now()).toISOString(),
        }));

      dirtyChatIdsRef.current.clear();
      if (!rows.length) return;

      pendingCloudWrites.current++;
      chatWrites.current = chatWrites.current.then(async () => {
      const liveRows = rows.filter(row => !removedIds.current.has(row.id));
      if (!liveRows.length) return;
      const { error } = await supabase.from("nexus_chats").upsert(liveRows, { onConflict: "id" });
      if(error)for(const row of rows)dirtyChatIdsRef.current.add(row.id);
      setSyncStatus(error ? "Sohbet yerel olarak kaydedildi" : "Tüm değişiklikler eşitlendi");
      }).catch(() => {
        for (const row of rows) dirtyChatIdsRef.current.add(row.id);
        setSyncStatus("Bulut kaydı başarısız");
      }).finally(() => { pendingCloudWrites.current--; });
    }, 850);
    return () => window.clearTimeout(timer);
  }, [chats, userId, loading, busy, supabase]);

  useEffect(() => {
    if (!userId || loading || busy) return;
    const controller = new AbortController();
    let refreshing = false;

    async function refreshChats() {
      if (document.visibilityState !== "visible" || refreshing || pendingCloudWrites.current) return;
      refreshing = true;
      try {
        const { data, error } = await supabase.from("nexus_chats")
          .select(CHAT_CLOUD_FIELDS).eq("user_id", userId)
          .order("updated_at", { ascending: false })
          .abortSignal(controller.signal);
        if (error || !data || controller.signal.aborted || pendingCloudWrites.current) return;
        setChats((current) => {
          const merged = new Map(current.map((chat) => [chat.id, chat]));
          let changed = false;
          for (const row of data) {
            if (row.user_id !== userId || removedIds.current.has(row.id) || dirtyChatIdsRef.current.has(row.id)) continue;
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
    const clean = text.trim().replace(/\s+/g, " ").slice(0, 240);
    if (!clean) return;
    setPrefs((p) => {
      if (
        p.memoryItems.some(
          (m) => m.text.toLocaleLowerCase("tr-TR") === clean.toLocaleLowerCase("tr-TR")
        )
      ) {
        return p;
      }
      return {
        ...p,
        memoryItems: [
          { id: uid(), text: clean, category, createdAt: Date.now(), approved },
          ...p.memoryItems,
        ].slice(0, 100),
      };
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
    opts?: { regenerateFrom?: Message[]; editIndex?: number; liveVoice?: boolean; quickRefine?: boolean; continuationModel?:string }
  ): Promise<string> {
    const rawContent = (text ?? input).trim();
    if ((!rawContent && !files.length && !opts?.regenerateFrom) || busy || abortRef.current || !activeChat) return "";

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

    if (!opts?.regenerateFrom && prefs.memoryMode === "hybrid" && !activeChat.projectId) {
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

    let accumulatedContent = "";
    let accumulatedReasoning = "";
    let receivedSources: RagSource[] = [];
    let receivedWebSources: WebSource[] = [];
    let metrics: ResponseMetrics | undefined;
    let routedModel: string | undefined;
    let completionStatus:CompletionStatus|undefined;
    let receivedDone=false;
    const batcher=createStreamBatcher(()=>{
      // Snapshot before enqueueing React state; never read mutable stream variables inside an updater.
      const patch={content:accumulatedContent,reasoning:accumulatedReasoning,
        ragSources:receivedSources.length?receivedSources:undefined,
        webSources:receivedWebSources.length?receivedWebSources:undefined,modelId:routedModel,metrics};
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
          memory: prefs.memoryMode !== "off" && !activeChat.projectId ? approvedMemory.map((m) => `• [${m.category}] ${m.text}`).join("\n") : "",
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
          },
          attachments: selectedFiles,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "İstek başarısız oldu.");
      }

      const pdfNotice = res.headers.get("X-Nexus-Pdf-Notice");
      if (pdfNotice) {
        try {
          setNotice(decodeURIComponent(pdfNotice));
        } catch {
          setNotice("PDF kapsamı bilgisi okunamadı.");
        }
      }
      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("text/event-stream") && res.body) {
        for await (const payloadStr of readSseData(res.body)) {
            if (payloadStr === "[DONE]") {receivedDone=true;continue;}

            try {
              const evt = JSON.parse(payloadStr);
              if(evt.type==="response_model"&&typeof evt.model==="string"&&evt.model.length<=180){routedModel=evt.model;}
              else if(evt.type==="completion_status"){completionStatus=sanitizeCompletionStatus(evt.status);}
              else if (evt.type === "sources" && Array.isArray(evt.sources)) {
                receivedSources = evt.sources;
              } else if(evt.type==="web_sources") {
                receivedWebSources = sanitizeWebSources(evt.sources);
              } else if(evt.type==="completion_notice" && typeof evt.text==="string") {
                setNotice(evt.text.slice(0,300));
              } else if (evt.type === "reasoning" && typeof evt.text==="string") {
                accumulatedReasoning += evt.text;
              } else if (evt.type === "content" && typeof evt.text==="string") {
                accumulatedContent += evt.text;
              } else if (evt.type === "usage" && evt.usage) {
                metrics = sanitizeMetrics(evt.usage);
                routedModel = typeof evt.usage.model === "string" && evt.usage.model.length <= 180 ? evt.usage.model : undefined;
                recordUsage(
                  routedModel || requestModel || "default",
                  Number(evt.usage.promptTokens) || 0,
                  Number(evt.usage.completionTokens) || 0
                );
              }

              batcher.push();
            } catch {
              /* ignore malformed data frame */
            }
        }
      }

      if (contentType.includes("application/json")) {
        const answer=await res.json();
        accumulatedContent=answer.reply || "";
        accumulatedReasoning=answer.reasoning || "";
        routedModel=answer.model;
        completionStatus=sanitizeCompletionStatus(answer.completionStatus);
        receivedDone=true;
        receivedSources=answer.ragSources || [];
        receivedWebSources=sanitizeWebSources(answer.webSources);
        metrics=sanitizeMetrics(answer.usage);
        if(metrics)recordUsage(routedModel || requestModel || "default",metrics.promptTokens,metrics.completionTokens);
        if(typeof answer.completionNotice==="string")setNotice(answer.completionNotice.slice(0,300));
      }
      completionStatus=transportCompletionStatus(completionStatus,receivedDone);
      if(completionStatus==="interrupted"&&accumulatedContent.trim())setNotice("Yanıt kesildi. Alınan bölüm korundu.");
      batcher.cancel(); // final update carries every received chunk and metadata
      if (!accumulatedContent.trim()) {
        accumulatedContent = "Yanıt alınamadı. Modeli değiştirip tekrar dene.";
      }

      updateChat(targetChatId, (c) => ({
        ...c,
        title: c.title === "Yeni sohbet" ? titleFrom(userText) : c.title,
        updatedAt: Date.now(),
        messages: c.messages.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                content: accumulatedContent,
                reasoning: accumulatedReasoning,
                ragSources: receivedSources.length ? receivedSources : undefined,
                            webSources: receivedWebSources.length ? receivedWebSources : undefined,
                            modelId: routedModel,
                            completionStatus,
                            metrics,
              }
            : m
        ),
      }));

      if (prefs.voiceResponses && !opts?.liveVoice && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(withoutInlineWebCitations(accumulatedContent,receivedWebSources.length));
        utterance.lang = "tr-TR";
        window.speechSynthesis.speak(utterance);
      }

      return accumulatedContent;
    } catch (error: any) {
      if (error?.name === "AbortError") {
        batcher.flush();
        batcher.cancel();
        if(accumulatedContent.trim())updateChat(targetChatId,c=>({...c,messages:c.messages.map(m=>m.id===assistantId?{...m,content:accumulatedContent,reasoning:accumulatedReasoning,modelId:routedModel,completionStatus:"stopped"}:m)}));
        if(!accumulatedContent.trim()&&!receivedSources.length&&!receivedWebSources.length){
          updateChat(targetChatId,c=>({...c,messages:c.messages.filter(m=>m.id!==assistantId)}));
        }
        setNotice("Yanıt oluşturma durduruldu.");
      } else {
        batcher.cancel();
        const message = error instanceof Error ? error.message : "Bilinmeyen hata";
        if(accumulatedContent.trim())setNotice("Bağlantı kesildi. Alınan yanıt korundu.");
        updateChat(targetChatId, (c) => ({
          ...c,
          updatedAt: Date.now(),
          messages: c.messages.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content: accumulatedContent.trim()?accumulatedContent:`**İstek tamamlanamadı**\n${message}`,
                  reasoning:accumulatedReasoning,
                  modelId:routedModel,
                  completionStatus:"interrupted",
                }
              : m
          ),
        }));
      }
      return "";
    } finally {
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
    function finish(content:string){
      updateChat(targetChatId,c=>({...c,title:c.title==="Yeni sohbet"?titleFrom(prompt):c.title,updatedAt:Date.now(),
        messages:c.messages.map(m=>m.id===assistantId?{...m,content}:m)}));
    }
    try{
      const response=await fetch("/api/image/generate",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({prompt,size:"1024x1024"}),cache:"no-store",signal:controller.signal});
      if(!response.ok){
        const body=await response.json().catch(()=>null);
        const code=body?.error;
        const message=code==="budget_unavailable"?"NEXUS günlük görsel kotası veya bütçesi yetersiz.":
          code==="provider_credit"?"Görsel sağlayıcısının bakiyesi yetersiz.":
          code==="rate_limited"?"NEXUS istek sınırı doldu. Bir dakika sonra tekrar deneyebilirsin.":
          response.status===429?"Görsel sağlayıcısının istek sınırı doldu.":
          code==="busy"?"Başka bir görsel işlemi sürüyor.":response.status===401?"Görsel üretimine erişim iznin yok.":"Görsel oluşturulamadı.";
        if(!controller.signal.aborted)finish(message);
        return;
      }
      if(response.headers.get("content-type")!=="image/jpeg")throw Error("invalid image response");
      const blob=await response.blob();
      if(!blob.size||blob.size>7*1024*1024)throw Error("invalid image");
      if(controller.signal.aborted||removedIds.current.has(targetChatId))return;
      const url=URL.createObjectURL(blob);
      const next=[...imagePreviewsRef.current,{accountId,chatId:targetChatId,messageId:assistantId,url}];
      while(next.length>6){const old=next.shift();if(old)URL.revokeObjectURL(old.url);}
      imagePreviewsRef.current=next;setImagePreviews(next);
      finish("Görsel oluşturuldu. Bu oturumda görüntülenebilir; saklamak için indir.");
    }catch{
      if(!controller.signal.aborted)finish("Görsel oluşturulamadı. Tekrar deneyebilirsin.");
    }finally{
      if(controller.signal.aborted&&!removedIds.current.has(targetChatId))finish("Görsel oluşturma durduruldu.");
      if(abortRef.current===controller){abortRef.current=null;setBusy(false);setStreamingMessageId(null);}
    }
  }

  const openMessageCanvas=useCallback((doc:CanvasDoc)=>setCanvasDoc({
    ...doc,versions:[{id:uid(),label:"v1",content:doc.content,createdAt:Date.now()}],activeVersionIndex:0,
  }),[]);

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

  const brandHome=Boolean(activeChat&&!activeGem&&!busy&&activeChat.messages.every(m=>m.id==="intro"));
  const verifiedAdmin=Boolean(userId&&adminAccountId===userId);
  const starter=(p:string)=>{setInput(p);textareaRef.current?.focus();};
  return (
    <main
      className={`nexus-app ${sidebarOpen ? "sidebar-visible" : "sidebar-hidden"} ${
        canvasDoc ? "canvas-active" : ""
      }`}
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
          for(const preview of imagePreviewsRef.current.filter(p=>p.chatId===id))URL.revokeObjectURL(preview.url);
          imagePreviewsRef.current=imagePreviewsRef.current.filter(p=>p.chatId!==id);setImagePreviews(imagePreviewsRef.current);
          chatWrites.current = chatWrites.current.then(async () => {
            const { error } = await supabase.from("nexus_chats").delete().eq("id", id).eq("user_id", userId);
            if (error) {
              removedIds.current.delete(id);
              const original = chats.find(c => c.id === id);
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
            onToggleCanvas={() =>
              setCanvasDoc((prev) =>
                prev
                  ? null
                  : {
                      title: "App.jsx",
                      language: "jsx",
                      content:
                        "export default function App() {\n  const [count, setCount] = useState(0);\n  return (\n    <div className=\"p-8 text-center\">\n      <h1 className=\"text-2xl font-bold mb-4\">NEXUS Canvas 2.0</h1>\n      <button onClick={() => setCount(c => c + 1)} className=\"px-4 py-2 bg-blue-600 text-white rounded-lg\">\n        Tıklandı: {count}\n      </button>\n    </div>\n  );\n}",
                    }
              )
            }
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
              return preview?{...m,imageUrl:preview.url}:m;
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
        {brandHome&&!canvasDoc&&<NexusHomeRail isAdmin={verifiedAdmin} onSettings={()=>{setSettingsTab("general");setShowSettings(true);}}/>}

        {canvasDoc && (
          <CanvasPanel
            doc={canvasDoc}
            onChange={setCanvasDoc}
            onClose={() => setCanvasDoc(null)}
            onAskNexusRefine={(prompt) => void send(prompt)}
            onNotify={(msg) => setNotice(msg)}
          />
        )}
      </div>

      <LiveVoiceModal
        open={liveVoiceOpen}
        onClose={() => setLiveVoiceOpen(false)}
        onSendVoiceMessage={(transcript) => send(transcript, { liveVoice: true })}
      />

      {gemModalState.open && (
        <GemModal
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

      {showSettings && (
        <SettingsModal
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
            await chatWrites.current;
            const {error} = await supabase.from("nexus_chats").delete().eq("user_id", userId);
            if(error){ chats.forEach(c=>removedIds.current.delete(c.id)); setNotice("Sohbetler silinemedi."); return; }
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

