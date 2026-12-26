"use client";
import {useCallback,useEffect,useRef,useState,type RefObject} from "react";
import type {SupabaseClient} from "@supabase/supabase-js";
import type {Chat,Message,Prefs} from "../../types/nexus";
import {retainUnsentShell} from "./composer-drafts";
import {useComposerDrafts} from "./use-composer-drafts";
import {uid,newChat,safeMessageList} from "../nexus-utils";
import {readCloudChatHistory,writeCloudChat,type CloudChat} from "./cloud-history";
import {readCloudChatChanges} from "./cloud-changes";
import {deleteCloudChats} from "./cloud-delete";
import {confirmedMissingChats,removeConfirmedChats,recoverConflictChat} from "./history-deletion";
import {createHistoryWriter} from "./history-writer";
import {compareChatVersions} from "./chat-timestamps";
import {cloudSupersedesTurnDraft} from "./resumable-turn";
import {createHistoryRefreshGate,HISTORY_REFRESH_INTERVAL_MS} from "./history-refresh";
import {planChatWrites,resolveChatWriteVersion,acknowledgeChatDraft,mergeRemoteChatRows,type ChatWriteAcknowledgement} from "./sync-state";
import {chatStorageKey,draftStorageKey,readStoredChats,storeChatDrafts as persistChatDrafts,readCloudChat as decodeCloudChat,decodeChatBackup,mergeChatBackup} from "./browser-storage";

const chatDecodeOptions={decode:safeMessageList,uid};
const readCloudChat=(row:CloudChat,gemId?:string)=>decodeCloudChat(row,safeMessageList,gemId);
export function storeChatDrafts(accountId:string,drafts:ReadonlyMap<string,Chat>){
 try{return persistChatDrafts(window.sessionStorage,accountId,drafts);}catch{return false;}
}
function loadBrowserChats(storage:"localStorage"|"sessionStorage",key:string){
 try{return readStoredChats(window[storage],key,chatDecodeOptions);}catch{return [];}
}

type HistoryOptions={
 supabase:SupabaseClient;userId:string;loading:boolean;busy:boolean;
 canvasAccountRef:RefObject<string>;setNotice:(message:string)=>void;setSyncStatus:(message:string)=>void;
};

export function useChatHistory({supabase,userId,loading,busy,canvasAccountRef,setNotice,setSyncStatus}:HistoryOptions){
  const [chats, setChats] = useState<Chat[]>([]);
  const refreshSnapshot=useRef<Chat[]>([]);
  useEffect(()=>{refreshSnapshot.current=chats;},[chats]);
  const [activeId, setActiveId] = useState("");
  const composer=useComposerDrafts(userId,activeId);
  const {load:loadComposers,forget:forgetComposers}=composer;
  const chatWrites = useRef(Promise.resolve());
  const pendingCloudWrites = useRef(0);
  const pendingChatDrafts = useRef(new Map<string, Chat>());
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const historyIncomplete = useRef(false);
  const chatWriteVersions = useRef(new Map<string, ChatWriteAcknowledgement>());
  const chatWriteConflicts = useRef(new Set<string>());
  const removedIds = useRef(new Set<string>());
  const dirtyChatIdsRef = useRef<Set<string>>(new Set());
  const restoreHistory=useCallback((id:string,cloudChatResult:Awaited<ReturnType<typeof readCloudChatHistory>>)=>{
    const composers=loadComposers(id);
    const stored = new Map(loadBrowserChats("localStorage",chatStorageKey(id)).map(chat => [chat.id, chat]));
    const drafts = new Map(loadBrowserChats("sessionStorage",draftStorageKey(id)).map(chat => [chat.id, chat]));
    const remoteIds=new Set(cloudChatResult.data.map(row=>row.id));
    // A tab may close before the debounce or while offline. The local import
    // marker outlives sessionStorage until the insert has been acknowledged.
    for(const chat of stored.values()){
      if(chat.pendingImport&&!drafts.has(chat.id)&&!remoteIds.has(chat.id))drafts.set(chat.id,chat);
    }
    const missing=confirmedMissingChats([...stored.values(),...drafts.values()],remoteIds,cloudChatResult.complete);
    for(const deletedId of missing){stored.delete(deletedId);drafts.delete(deletedId);removedIds.current.add(deletedId);dirtyChatIdsRef.current.delete(deletedId);}
    for (const [draftId, draft] of drafts) {
      const cached = stored.get(draftId);
      if (cached?.localReason === "conflict" && !draft.localReason) drafts.set(draftId, cached);
      else stored.set(draftId, draft);
    }
    const localChats: Chat[] = [...stored.values()].map(chat => {
      if (chat.localReason !== "conflict") return chat;
      const recovered = recoverConflictChat(chat,uid());
      if (drafts.delete(chat.id)) drafts.set(recovered.id, recovered);
      return recovered;
    });
    pendingChatDrafts.current = drafts;

    const localById = new Map(localChats.map(chat => [chat.id, chat]));
    const loadedById = cloudChatResult.complete ? new Map(localChats.filter(chat => chat.localReason||retainUnsentShell(chat,composers.entries)).map(chat => [chat.id, chat])) : localById;
    for (const row of cloudChatResult.data) {
      const local = localById.get(row.id);
      const cloud = readCloudChat(row, local?.gemId);
      if (cloudChatResult.complete || !local || cloud.updatedAt > local.updatedAt) {
        loadedById.set(row.id, cloud);
      }
    }
    for (const draft of [...drafts.values()]) {
      const remote=loadedById.get(draft.id);
      if(remote&&cloudSupersedesTurnDraft(remote,draft)){drafts.delete(draft.id);dirtyChatIdsRef.current.delete(draft.id);continue;}
      loadedById.set(draft.id, draft);
      if (!draft.localReason) dirtyChatIdsRef.current.add(draft.id);
    }
    if(cloudChatResult.complete){
      forgetComposers(new Set([...composers.entries.keys()].filter(chatId=>!loadedById.has(chatId))));
    }
    storeChatDrafts(id,drafts);
    const loadedChats = [...loadedById.values()].sort((a, b) => b.updatedAt - a.updatedAt);
    historyIncomplete.current = !cloudChatResult.complete;
    if (historyIncomplete.current) setSyncStatus("Bulut geçmişi eksik, yeniden denenecek");
    else setSyncStatus(loadedChats.length ? "Buluttan yüklendi" : "Hazır");
    if (!loadedChats.some(c => !c.archived)) loadedChats.unshift(newChat());
    setChats(loadedChats);
    const focused=loadedChats.find(c=>c.id===composers.focused&&!c.archived);
    setActiveId(focused?.id??loadedChats.find(c => !c.archived)!.id);
  },[setSyncStatus,loadComposers,forgetComposers]);

  const writer=useRef<ReturnType<typeof createHistoryWriter>|null>(null);
  useEffect(()=>{
    if(!userId||loading)return;
    const checkpoint=createHistoryWriter(rows=>{
      const drafts=pendingChatDrafts.current;
      const conflict=rows.some(chat=>chat.localReason==="conflict");
      try{
        localStorage.setItem(chatStorageKey(userId),JSON.stringify(rows));
        for(const [id,draft] of drafts)if(draft.localReason)drafts.delete(id);
        if(conflict)setNotice("Sohbetin yerel kopyası korundu. Bulut sürümünü ayrı görmek için sayfayı yenile.");
      }catch{
        if(conflict)setNotice("Yerel kopya tarayıcıya kaydedilemedi. Sayfayı yenilemeden önce sohbeti dışa aktar.");
        else setNotice("Sohbet geçmişi bu cihazda önbelleğe alınamadı.");
      }
      if(!storeChatDrafts(userId,drafts)&&drafts.size&&!conflict){
        setNotice("Taslak tarayıcıya kaydedilemedi. Sayfayı yenilemeden önce sohbeti dışa aktar.");
      }
    },()=>canvasAccountRef.current===userId);
    writer.current=checkpoint;
    const hidden=()=>{if(document.visibilityState==="hidden")checkpoint.flush();};
    window.addEventListener("pagehide",checkpoint.flush);
    document.addEventListener("visibilitychange",hidden);
    return ()=>{
      window.removeEventListener("pagehide",checkpoint.flush);
      document.removeEventListener("visibilitychange",hidden);
      checkpoint.close();
      writer.current=null;
    };
  },[userId,loading,canvasAccountRef,setNotice]);

  useEffect(()=>{
    if(!userId||loading||canvasAccountRef.current!==userId)return;
    const drafts=pendingChatDrafts.current;
    let urgent=false;
    for(const chat of chats){
      if(removedIds.current.has(chat.id))continue;
      if(chat.pendingImport&&!drafts.has(chat.id))dirtyChatIdsRef.current.add(chat.id);
      if((dirtyChatIdsRef.current.has(chat.id)&&!chat.localReason)||chat.localReason==="conflict"){
        // The first dirty version must survive even an immediate interruption.
        if(!drafts.has(chat.id)||chat.localReason==="conflict")urgent=true;
        drafts.set(chat.id,chat);
      }
    }
    writer.current?.schedule(chats,busy,urgent);
  },[chats,userId,loading,busy,canvasAccountRef,setNotice]);

  useEffect(() => {
    const retry = () => setReconnectAttempt(previous => previous + 1);
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, []);

  useEffect(() => {
    if (!userId || loading || chats.length === 0 || busy || !dirtyChatIdsRef.current.size) return;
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
            setChats(current => current.map(chat => chat.id === id ? { ...chat, pendingImport:undefined, cloudVersion: result.version } : chat));
            saved = true;
          } else if (result.status === "conflict") {
            chatWriteConflicts.current.add(id);
            setChats(current => current.map(chat => chat.id === id ? { ...chat, pendingImport:undefined, localReason: "conflict" } : chat));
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
  }, [chats, userId, loading, busy, reconnectAttempt, supabase,canvasAccountRef,setSyncStatus]);

  useEffect(() => {
    if (!userId || loading || busy) return;
    const controller = new AbortController();
    const refreshGate=createHistoryRefreshGate();

    async function refreshChats() {
      if(!refreshGate.begin(performance.now(),!controller.signal.aborted&&document.visibilityState==="visible"&&!pendingCloudWrites.current))return;
      try {
        let data: CloudChat[] | null;
        let completeIds:ReadonlySet<string>|undefined;
        const snapshot=refreshSnapshot.current;
        if (historyIncomplete.current) {
          const result = await readCloudChatHistory(supabase, userId, controller.signal);
          if (!result.complete || controller.signal.aborted || pendingCloudWrites.current) return;
          data = result.data;
          completeIds=new Set(data.map(row=>row.id));
          historyIncomplete.current = false;
          setSyncStatus("Buluttan yüklendi");
        } else {
          data=await readCloudChatChanges(supabase,userId,snapshot,controller.signal,ids=>{completeIds=ids;});
          if(controller.signal.aborted||pendingCloudWrites.current)return;
        }
        if(!data||controller.signal.aborted||canvasAccountRef.current!==userId||pendingCloudWrites.current)return;
        const missing=new Set(completeIds?confirmedMissingChats(snapshot,completeIds,true):[]);
        // A deleted cloud-backed conversation must not become a resurrected local draft.
        if(missing.size){
          forgetComposers(missing);
          for(const id of missing){removedIds.current.add(id);dirtyChatIdsRef.current.delete(id);pendingChatDrafts.current.delete(id);chatWriteConflicts.current.delete(id);chatWriteVersions.current.delete(id);}
          storeChatDrafts(userId,pendingChatDrafts.current);
        }
        if(!data.length&&!missing.size)return;
        const rows=data;
        setChats(current=>mergeRemoteChatRows(removeConfirmedChats(current,missing),rows,{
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
  }, [userId, loading, busy, supabase,setSyncStatus,canvasAccountRef,forgetComposers]);


  const markDirty = useCallback((id: string) => {
    dirtyChatIdsRef.current.add(id);
  }, []);

  // A server-owned turn updates the actual cloud row. Adopt it without queuing a stale browser write.
  const adoptServerChat=useCallback((row:CloudChat,turnId:string,account:string)=>{
    if(canvasAccountRef.current!==account||row.user_id!==account||removedIds.current.has(row.id)||!Array.isArray(row.messages)||!row.messages.some(m=>m?.id===turnId&&m?.serverTurnId===turnId))return false;
    const known=refreshSnapshot.current.find(c=>c.id===row.id);
    if(known?.cloudVersion&&row.updated_at&&compareChatVersions(known.cloudVersion,row.updated_at)>0)return false;
    dirtyChatIdsRef.current.delete(row.id);chatWriteConflicts.current.delete(row.id);chatWriteVersions.current.delete(row.id);
    if(pendingChatDrafts.current.delete(row.id))storeChatDrafts(account,pendingChatDrafts.current);
    setChats(previous=>{
      const local=previous.find(c=>c.id===row.id);
      if(local?.cloudVersion&&row.updated_at&&compareChatVersions(local.cloudVersion,row.updated_at)>0)return previous;
      const next=readCloudChat(row,local?.gemId);
      return [next,...previous.filter(c=>c.id!==row.id)].sort((a,b)=>b.updatedAt-a.updatedAt);
    });
    return true;
  },[canvasAccountRef]);
  const currentWriteVersion=useCallback((chat:Chat)=>resolveChatWriteVersion(chat.cloudVersion,chatWriteVersions.current.get(chat.id)),[]);

  // Hide the row immediately, but keep the draft and preview until the one
  // account-scoped delete settles. Never issue a second request on failure.
  function deleteChat(chat:Chat, onDeleted:()=>void) {
    const {id}=chat;
    const ownsHistory=()=>Boolean(userId) && canvasAccountRef.current===userId;
    if(!ownsHistory() || removedIds.current.has(id))return;
    removedIds.current.add(id);
    pendingCloudWrites.current++;
    setChats(current=>current.filter(c=>c.id!==id));
    chatWrites.current=chatWrites.current.then(async()=>{
      if(!ownsHistory())return;
      const deleted=await deleteCloudChats(supabase,userId,{kind:"single",id});
      if(!ownsHistory())return;
      if(!deleted){
        removedIds.current.delete(id);
        const draft=pendingChatDrafts.current.get(id);
        if(draft && !draft.localReason)markDirty(id);
        setChats(current=>current.some(c=>c.id===id)?current:[...current,chat]);
        setNotice("Sohbet buluttan silinemedi. Tekrar deneyebilirsin.");
        return;
      }
      dirtyChatIdsRef.current.delete(id);
      chatWriteVersions.current.delete(id);
      chatWriteConflicts.current.delete(id);
      if(pendingChatDrafts.current.delete(id))storeChatDrafts(userId,pendingChatDrafts.current);
      forgetComposers(new Set([id]));
      onDeleted();
    }).finally(()=>{pendingCloudWrites.current--;});
  }

  async function importChatBackup(file:File,restoreAppearance?:(prefs:Pick<Partial<Prefs>,"theme"|"appearance">)=>void) {
    if(!file||!userId)return;
    try{
      const raw=await file.text();
      if(canvasAccountRef.current!==userId)return;
      const backup=decodeChatBackup(JSON.parse(raw),userId,chatDecodeOptions);
      if(backup.error){setNotice("Bu yedek başka bir hesaba ait.");return;}
      const removed=new Set(removedIds.current);
      setChats(current=>mergeChatBackup(current,backup.chats,removed));
      if(restoreAppearance&&Object.keys(backup.appearance).length)restoreAppearance(backup.appearance);
      setNotice("Yedek okundu. Eklenen sohbetler bulutla eşitlenecek.");
    }catch{
      if(canvasAccountRef.current===userId)setNotice("Sohbet yedeği okunamadı.");
    }
  }

  function updateChat(id: string, updater: (chat: Chat) => Chat) {
    markDirty(id);
    setChats((prev) => prev.map((c) => (c.id === id ? updater(c) : c)));
  }

  function patchMessages(id: string, messages: Message[]) {
    updateChat(id, (c) => ({ ...c, messages, updatedAt: Date.now() }));
  }
  return {composer,chats,setChats,activeId,setActiveId,markDirty,updateChat,patchMessages,restoreHistory,deleteChat,importChatBackup,
    removedIds,dirtyChatIdsRef,chatWrites,pendingChatDrafts,adoptServerChat,currentWriteVersion};
}
