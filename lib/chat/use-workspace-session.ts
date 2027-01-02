"use client";
import {trialNotice,usageBalance,type UsageBalance} from "../core/usage-balance";
import {usePreferenceSync} from "./use-preference-sync";
import {readCanvasDraft, writeCanvasDraft} from "../workspace/canvas-draft";
import {normalizeChatSpendingPreference, type ChatSpendingPreference} from "../core/chat-spending";
import {preferenceSnapshot,recordForgetting,type PreferenceSnapshot} from "./preference-state";
import {normalizeAccountStatus, normalizeAccountModels, preferenceStorageKey, type AccountPlan} from "../core/account-bootstrap";
import {useCallback, useEffect, useEffectEvent, useMemo, useRef, useState} from "react";
import {useRouter} from "next/navigation";
import {createClient} from "../../utils/supabase/client";
import {CanvasDoc, DEFAULT_PREFS, ModelInfo, Prefs} from "../../types/nexus";
import {useDictation} from "./use-dictation";
import {watchChatHttp} from "./http-timing";
import {watchAccount} from "./account-session";
import {useChatHistory} from "./use-chat-history";

// One subscription owns account bootstrap, scoped history and preference hydration.
export function useWorkspaceSession(
  busy: boolean,
  setNotice: (message: string) => void,
  resetWorkspace: () => void,
) {
  const router = useRouter();
  const reset = useEffectEvent(resetWorkspace);
  const supabase = useMemo(() => createClient(), []);

  const [userId, setUserId] = useState("");
  const [email, setEmail] = useState("");
  const [startupFailed,setStartupFailed]=useState(false);
  const [loading, setLoading] = useState(true);
  const [syncStatus, setSyncStatus] = useState("Bağlanıyor");
  const [prefs,replacePrefs] = useState<Prefs>(DEFAULT_PREFS);
  const setPrefs=useCallback((change:Prefs|((p:Prefs)=>Prefs))=>{
    const now=Date.now();
    replacePrefs(previous=>recordForgetting(previous,typeof change==="function"?change(previous):change,now));
  },[]);
  const initialPrefs=useRef<PreferenceSnapshot|null>(null);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [showSpendingChoice,setShowSpendingChoice]=useState(false);
  const [savedSpendingChoice,setSavedSpendingChoice]=useState<{accountId:string;choice:ChatSpendingPreference}|null>(null);

  const [personalAccount,setPersonalAccount]=useState("");
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [modelsError, setModelsError] = useState("");
  const [provider, setProvider] = useState("AI SAĞLAYICISI");
  const [configured, setConfigured] = useState(false);
  const [adminAccountId, setAdminAccountId] = useState("");
  const [imageStudioAccountId,setImageStudioAccountId]=useState("");
  const [imageHistoryAccountId,setImageHistoryAccountId]=useState("");
  const [canvasCloudAccountId,setCanvasCloudAccountId]=useState("");
  const [imageReservation,setImageReservation]=useState("$0.25");
  const [credits,setCredits]=useState<UsageBalance|null>(null);
  const catalogVersion=useRef(0);
  const usageVersion=useRef(0);
  const [planStatus, setPlanStatus] = useState<AccountPlan|null>(null);
  const [projects, setProjects] = useState<{id:string;name:string}[]>([]);
  const [canvasSaveFailed,setCanvasSaveFailed]=useState(false);
  const [canvasDoc, setCanvasDoc] = useState<CanvasDoc | null>(null);
  const canvasAccountRef=useRef("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const history = useChatHistory({
    supabase, userId, loading, busy, canvasAccountRef, setNotice, setSyncStatus,
  });
  const {restoreHistory, setChats, composer} = history;
  const {input, setInput, reset: resetComposers} = composer;
  const dictation = useDictation({input, onInput:setInput, onNotice:setNotice, textareaRef});
  const {cancelDictation} = dictation;
  useEffect(()=>userId?watchChatHttp():undefined,[userId]);
  useEffect(()=>watchAccount(supabase,{
    onReset(hasSession){
      reset();
      cancelDictation();
      setLoading(true);
      setUserId("");
      initialPrefs.current=null;
      replacePrefs(DEFAULT_PREFS);
      setPrefsLoaded(false);
      setEmail("");
      setProjects([]);
      catalogVersion.current++;
      usageVersion.current++;
      setCredits(null);
      setPlanStatus(null);
      setPersonalAccount("");
      setModels([]);
      setModelsError("");
      setAdminAccountId("");
      setImageStudioAccountId("");
      setConfigured(false);
      setSyncStatus("Bağlanıyor");
      setSavedSpendingChoice(null);
      setShowSpendingChoice(false);
      setImageHistoryAccountId("");
      setCanvasCloudAccountId("");
      setChats([]);
      const canvasAccount=canvasAccountRef.current;
      resetComposers(canvasAccount);
      setCanvasSaveFailed(false);
      canvasAccountRef.current="";
      try{if(canvasAccount)writeCanvasDraft(window.sessionStorage,canvasAccount,null);}catch{/* storage unavailable */}
      setCanvasDoc(null);
      window.location.replace(hasSession ? "/" : "/login");
    },
    onAnonymous(){router.replace("/login");setLoading(false);},
    onFailure(){setStartupFailed(true);},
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
      let savedPrefs: unknown = {};
      try {
        savedPrefs = JSON.parse(localStorage.getItem(preferenceStorageKey(id)) || "{}");
      } catch {
        savedPrefs = {};
      }

      if(!projectResult.error)setProjects(projectResult.data||[]);

      const snapshot=preferenceSnapshot(id,cloudPrefsResult.data,cloudPrefsResult.error,savedPrefs);
      const hydrated=snapshot.value;
      initialPrefs.current=snapshot;
      replacePrefs(hydrated);
      if(!snapshot.available)setSyncStatus("Ayarlar doğrulanamadı. Hafıza geçici olarak kapalı.");
      const savedChoice=snapshot.available&&snapshot.version!==undefined?normalizeChatSpendingPreference(hydrated.chatSpendingPreference):undefined;
      setSavedSpendingChoice(savedChoice?{accountId:id,choice:savedChoice}:null);
      setPrefsLoaded(true);

      if (statusResponse?.ok) {
        const s = await statusResponse.json().catch(()=>null);
        if (signal.aborted) return;
        const status=normalizeAccountStatus(s,id);
        setPersonalAccount(s?.byok===true&&s.accountId===id?id:"");
        setProvider(status.provider);
        setConfigured(status.configured);
        setAdminAccountId(status.adminAccountId);
        setImageStudioAccountId(status.imageStudioAccountId);
        setImageHistoryAccountId(status.imageHistoryAccountId);
        setCanvasCloudAccountId(status.canvasCloudAccountId);
        setImageReservation(status.imageReservation);
        setCredits(usageBalance(s,id));
        setPlanStatus(status.plan);
        if(snapshot.available&&!hydrated.model&&status.model)replacePrefs(p=>({...p,model:status.model}));
      }
      if (modelResponse?.ok) {
        const m = await modelResponse.json().catch(()=>null);
        if (signal.aborted) return;
        const catalog=normalizeAccountModels(m,id);
        if(catalog.matches||catalog.foreign){
          setPlanStatus(catalog.plan);
          if(catalog.foreign||m?.wallet!==undefined)setCredits(usageBalance(m,id));
        }
        setModels(catalog.models);
        setModelsError(catalog.note);
      } else if (modelResponse) {
        const m = await modelResponse.json().catch(() => ({}));
        if (signal.aborted) return;
        setModelsError(m.error || "Model listesi alınamadı.");
      }
      setLoading(false);
    }
  }),[router,supabase,cancelDictation,restoreHistory,setChats,resetComposers]);

  usePreferenceSync({prefs, userId, loading, prefsLoaded, supabase, initialPrefs, replacePrefs, setSavedSpendingChoice, setSyncStatus});

  // Auto changes the quota but not the paid catalog. Avoid reloading both
  // provider catalogs and all entitlements after each free answer.
  const refreshUsage=useCallback(async()=>{
    if(!userId||canvasAccountRef.current!==userId)return;
    const version=++usageVersion.current;
    try{
      const response=await fetch("/api/models?usage=only",{cache:"no-store",signal:AbortSignal.timeout(8000)});
      const data=response.ok?await response.json():null;
      if(version===usageVersion.current&&canvasAccountRef.current===userId){
        const next=usageBalance(data,userId);
        setCredits(next);
        if(next?.trialLeft===0)setNotice(trialNotice);
      }
    }catch{
      if(version===usageVersion.current&&canvasAccountRef.current===userId)setCredits(null);
    }
  },[userId,setNotice]);
  const refreshModels = useCallback(async () => {
    if(!userId||canvasAccountRef.current!==userId)return;
    const version=++catalogVersion.current;
    const usage=++usageVersion.current;
    try {
      const response = await fetch("/api/models", {cache: "no-store",signal:AbortSignal.timeout(15000)});
      const data = await response.json();
      if(version!==catalogVersion.current||canvasAccountRef.current!==userId)return;
      if (!response.ok) throw new Error(data.error || "Model listesi alınamadı.");
      const catalog=normalizeAccountModels(data,userId);
      if(!catalog.matches)throw new Error("Hesap durumu doğrulanamadı. Sayfayı yenile.");
      if(usage===usageVersion.current)setCredits(usageBalance(data,userId));
      setPlanStatus(catalog.plan);
      setModels(catalog.models);
      setModelsError(catalog.note);
    } catch (error) {
      if(version!==catalogVersion.current||canvasAccountRef.current!==userId)return;
      if(usage===usageVersion.current)setCredits(null);
      setPlanStatus(null);
      setModelsError(error instanceof Error ? error.message : "Model listesi alınamadı.");
    }
  }, [userId]);

  useEffect(()=>{
    if(!userId||loading)return;
    let lastFocus=-Infinity;
    let pending=false;
    const focus=()=>{
      const now=performance.now();
      if(pending||now-lastFocus<10000)return;
      lastFocus=now;
      pending=true;
      void refreshModels().finally(()=>{pending=false;});
    };
    window.addEventListener("focus",focus);
    return ()=>window.removeEventListener("focus",focus);
  },[userId,loading,refreshModels]);

  return {
    personalActive:Boolean(userId&&personalAccount===userId),
    credits:credits?.accountId===userId?credits:null,
    supabase, userId, email, loading, startupFailed, syncStatus, history, dictation, textareaRef,
    prefs, setPrefs, prefsLoaded, showSpendingChoice, setShowSpendingChoice, savedSpendingChoice,
    provider, configured, adminAccountId, planStatus, models, modelsError, refreshModels,refreshUsage,
    imageStudioAccountId, imageHistoryAccountId, imageReservation, projects,
    canvasCloudAccountId, canvasAccountRef, canvasDoc, setCanvasDoc, canvasSaveFailed, setCanvasSaveFailed,
  };
}

export type WorkspaceSession = ReturnType<typeof useWorkspaceSession>;
