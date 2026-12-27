"use client";
import {useWorkspaceChats} from "../lib/chat/use-workspace-chats";
import {createWorkspaceSender,type RecoveryTarget} from "../lib/chat/workspace-send";
import {useWorkspaceTurns} from "../lib/chat/use-workspace-turns";
import dynamic from "next/dynamic";
import {useWorkspaceSession} from "../lib/chat/use-workspace-session";
import {useWorkspaceView} from "../lib/chat/use-workspace-view";
import {composerActions} from "../lib/chat/workspace-composer";
import {useImagePreviews} from "../lib/chat/workspace-image";
import {useChatDisplay, useVisibleChats} from "../lib/chat/use-workspace-projection";
import {temporaryMemoryKey} from "../lib/workspace/memory-lifecycle";
import {addMemoryRecord} from "../lib/workspace/memory-records";
import {initializeCanvasVersions, canvasHasUnsavedChanges, starterCanvas} from "../lib/workspace/canvas-versions";
import {writeCanvasDraft} from "../lib/workspace/canvas-draft";
import {normalizeChatSpendingPreference} from "../lib/core/chat-spending";
import {ChatSpendingDialog} from "../components/ChatSpendingDialog";
import {canContinue, CONTINUATION_PROMPT} from "../lib/chat/completion-state";
import {useCallback, useEffect, useMemo, useRef, useState} from "react";
import {useRouter} from "next/navigation";
import {ChatProjectTools, ChatFileDropOverlay} from "../components/ChatWorkspaceTools";
import {BUILTIN_GEMS, CanvasDoc, MemoryCategory, UploadAttachment} from "../types/nexus";
import {buildEnhancedPrompt, newChat, uid} from "../lib/nexus-utils";
import {useInterfaceLanguage} from "../components/InterfaceLanguage";
import {spokenReply} from "../lib/core/speech";
import {withoutInlineWebCitations} from "../lib/core/inline-web-citations";
import {serializeChatMarkdown, serializeAccountBackup, backupFilename, downloadChatFile} from "../lib/chat/chat-export";
import {copyMessageText} from "../lib/chat/clipboard";
import {Sidebar} from "../components/Sidebar";
import {canSelectPaidModel} from "../lib/core/usage-balance";
import {WorkSubscription} from "../components/WorkSubscription";
import {workAllowed} from "../lib/core/work-access";
import {UsageLimits} from "../components/UsageLimits";
import {TopBar} from "../components/TopBar";
import {MessageList} from "../components/MessageList";
import {useFileInput} from "../lib/chat/use-file-input";
import {Composer} from "../components/Composer";
import {NexusSplash} from "../components/NexusBrand";
import {NexusMobileNav} from "../components/NexusMobileNav";
import {StudentWorkspaceNav} from "../components/StudentWorkspaceNav";
import type {WorkspaceArea} from "../lib/workspace/student-workspace";
import {conversationArea, chooseAreaChat} from "../lib/chat/conversation-area";
const LiveVoiceModal=dynamic(()=>import("../components/LiveVoiceModal").then(m=>m.LiveVoiceModal),{ssr:false});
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

import {useWorkDock} from "../lib/chat/use-work-dock";
const WorkPanel=dynamic(()=>import("./workspace/WorkPanel"),{ssr:false,loading:()=> <div role="status">…</div>});
export default function ChatWorkspace({legacyWork=false}:{legacyWork?:boolean}) {
  const router = useRouter();
  const {t}=useInterfaceLanguage();
  const [requestedArea,setArea]=useState<WorkspaceArea>(legacyWork?"work":"chat");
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
  const [recovery,setRecovery]=useState<RecoveryTarget|null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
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
    prefs, setPrefs, prefsLoaded, showSpendingChoice, setShowSpendingChoice,
    provider, configured, adminAccountId, credits, planStatus, models, modelsError, refreshModels,
    imageStudioAccountId, imageHistoryAccountId, imageReservation, projects,
    canvasCloudAccountId, canvasAccountRef, canvasDoc, setCanvasDoc, canvasSaveFailed, setCanvasSaveFailed,
  } = session;
  const [workPrompt,setWorkPrompt]=useState("");
  const workEnabled=workAllowed(userId,planStatus);
  const area:WorkspaceArea=workEnabled?requestedArea:"chat";
  useEffect(()=>{
    if(loading||!userId||workEnabled||requestedArea!=="work")return;
    setArea("chat");
    setWorkPrompt(userId);
    setFiles([]);
    setProjectFilter("");
    forwardWorkDraft.current=null;
    window.history.replaceState(window.history.state,"","/");
  },[loading,userId,workEnabled,requestedArea]);
  const view = useWorkspaceView(loading, prefs);
  const {
    sidebarOpen, setSidebarOpen, mobileMenu, setMobileMenu, search, setSearch, findOpen, setFindOpen,
    searchTarget, setSearchTarget, archiveView, setArchiveView, showSettings, setShowSettings,
    settingsTab, setSettingsTab, isDragging, setIsDragging, modelPickerOpen, setModelPickerOpen,
    liveVoiceOpen, setLiveVoiceOpen, gemModalState, setGemModalState, appearance,
  } = view;
  const {composer,chats,setChats,activeId,setActiveId,markDirty,updateChat,importChatBackup,removedIds}=history;
  const {input,setInput,editingMessageId}=composer;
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
  },[userId,activeId,cancelDictation,setFindOpen]);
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
  const [usageAccount,setUsageAccount]=useState("");
  const openUsage=useCallback(()=>{
    if(userId){setUsageAccount(userId);void refreshModels();}
  },[userId,refreshModels]);
  useEffect(()=>{
    if(!planStatus?.hasExtraCredits||planStatus.accountId!==userId)setExtraAccount("");
  },[planStatus,userId]);
  const paidAccess=canSelectPaidModel(userId,planStatus,credits);
  const effectiveModelId = models.some(m=>m.id===desiredModelId&&m.available!==false&&(m.free===true || paidAccess)) ? desiredModelId : "auto";
  const selectedModel = models.find((m) => m.id === effectiveModelId);
  const canUseExtra = Boolean(userId && planStatus?.accountId===userId && planStatus.hasExtraCredits && selectedModel && !selectedModel.free);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 190)}px`;
  }, [input]);

  const turns=useWorkspaceTurns({session,areaSelection,setArea,abortRef,setBusy,setStreamingMessageId,setNotice});
  const {stopGeneration,reconnect,retryConnection}=turns;

  function addMemory(text: string, category: MemoryCategory, approved = true) {
    const candidate={id:uid(),text,category,createdAt:Date.now(),approved};
    setPrefs(p=>{
      const memoryItems=addMemoryRecord(p.memoryItems,candidate);
      return memoryItems===p.memoryItems?p:{...p,memoryItems};
    });
  }

  const {fileRef,handleFiles,attachmentReadRef}=useFileInput({userId,activeChat,busy,files,models,
    effectiveModelId,attachmentTargetRef,attachmentEpochRef,canvasAccountRef,removedIds,setNotice,setFiles,onAttached:()=>composer.setNeedsFiles(true)});

  const attachments={files,setFiles,attachmentEpochRef,attachmentTargetRef,attachmentReadRef};
  const {createChat,changeArea:switchArea,chatActions,onForkMessage,onClearAllChats}=useWorkspaceChats({
    session,view,turns,activeChat,visibleChats,area,setArea,areaSelection,forwardWorkDraft,busy,
    streamingMessageId,attachments,setNotice,setRecovery,projectFilter,setProjectFilter,releasePreviews,
  });
  const send=createWorkspaceSender({
    session,turns,area,activeChat,busy,previews,attachments,approvedMemory,
    effectiveModelId,extraAccount,activeGem,forwardWorkDraft,
    addMemory,speakReply,setRecovery,setNotice,
    openMemory:()=>{setSettingsTab("memory");setShowSettings(true);},
  });

  const changeCanvas=useCallback((doc:CanvasDoc|null)=>{
    if(!userId||canvasAccountRef.current!==userId)return false;
    setCanvasDoc(doc);
    let saved=false;
    try{saved=writeCanvasDraft(window.sessionStorage,userId,doc);}catch{/* storage unavailable */}
    if(!saved)setNotice("Canvas sekme kaydı güncellenemedi. Son düzenlemeleri kaybetmemek için dosyayı indir.");
    setCanvasSaveFailed(Boolean(doc&&!saved));
    return saved;
  },[userId,canvasAccountRef,setCanvasDoc,setCanvasSaveFailed]);
  const confirmCanvasReplacement=useCallback(()=>!canvasDoc||(!canvasHasUnsavedChanges(canvasDoc)&&(canvasDoc.versions?.length??0)<=1)||window.confirm("Canvas düzenlemeleri ve oturum içi sürümleri kapanacak. Devam edilsin mi?"),[canvasDoc]);
  const openMessageCanvas=useCallback((doc:CanvasDoc)=>{if(confirmCanvasReplacement())changeCanvas(initializeCanvasVersions(doc,uid()));},[confirmCanvasReplacement,changeCanvas]);

  function changeArea(next:WorkspaceArea){
    if(next==="work"&&!workEnabled){
      forwardWorkDraft.current=null;
      setMobileMenu(false);
      setWorkPrompt(userId);
      return;
    }
    switchArea(next);
  }
  const {allowSubmit,taskBusy,currentDock,openWork,mini,setMini,routingNow,suggestWork,saveResult,navigate}=useWorkDock({
    legacyWork:legacyWork&&workEnabled,area,session,activeChat,attachments,busy,changeArea,setNotice,setMobileMenu,send});
  const {submitComposer, recoverTurn} = composerActions({
    composer, area, activeChat, userId, activeId, busy, files, abortRef, attachmentReadRef,
    forwardWorkDraft, textareaRef, recovery, openWork, suggestWork, setNotice, setModelPickerOpen,
    send,
  });

  const brandHome = useMemo(() => Boolean(activeChat && !activeGem && !busy &&
    activeChat.messages.every(m=>m.id==="intro")), [activeChat, activeGem, busy]);
  const favoriteModelIds = useMemo(() => Array.isArray(prefs.favoriteModelIds)
    ? prefs.favoriteModelIds.filter(id=>typeof id==="string").slice(0,100) : [], [prefs.favoriteModelIds]);
  // Typing a draft must not rebuild the model picker or its callbacks.
  const header = useMemo(() => (
    <TopBar credits={credits} onUsage={openUsage}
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
      hasPro={paidAccess}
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
  ), [credits,paidAccess,openUsage,modelPickerOpen, setModelPickerOpen, activeChat, findOpen, brandHome, setFindOpen,
    search, setSearch, setSidebarOpen, activeGem, provider, effectiveModelId, models, refreshModels,
    modelsError, planStatus, userId, favoriteModelIds, prefs.theme, setPrefs, area, canvasDoc,
    confirmCanvasReplacement, changeCanvas, setMobileMenu]);

  if(session.startupFailed)return <main className="loading-screen" role="alert">
    <p>Hesaba bağlanılamadı. Kayıtlı sohbetlerin korunuyor.</p>
    <button type="button" onClick={()=>window.location.reload()}>Yeniden dene</button>
  </main>;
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
      onClickCapture={navigate}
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

      {workPrompt===userId&&!workEnabled&&<WorkSubscription close={()=>setWorkPrompt("")}/>}
      {usageAccount===userId&&<UsageLimits balance={credits} free={planStatus?.plan==="free"}
        close={()=>setUsageAccount("")} refresh={refreshModels}/>}
      <Sidebar onUsage={openUsage}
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
        {...chatActions}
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
        <section className={`main-area${(!currentDock||mini)&&brandHome&&!(area==="work"&&canvasDoc)?" brand-home nexus-gold-atmosphere":""}`}>
          {header}

          <StudentWorkspaceNav area={area} onAreaChange={changeArea} disabled={busy||attachmentReadRef.current}/>
          {routingNow&&<div role="status" className="nx-resume">{t("Uygun araç seçiliyor…")}</div>}
          {currentDock&&mini&&<button type="button" className="nx-resume" onClick={()=>setMini(false)}>{t("Çalışmaya dön")} ↗</button>}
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
            workActive={Boolean(currentDock&&!mini)}
            workContent={currentDock?<div hidden={mini} key={currentDock.key}>
              <WorkPanel webAccess={prefs.webAccess!==false} taskBusy={taskBusy} chatBusy={busy} plan={currentDock.plan} uid={userId} pdf={currentDock.pdf} models={models} close={()=>setMini(true)} saveResult={saveResult}/>
            </div>:null}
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
              const original=models.find(m=>m.id===message.modelId&&m.available!==false&&(m.free===true||paidAccess));
              if(!original){setNotice("Önceki model şu anda erişilebilir değil; otomatik olarak başka modele geçilmedi.");return;}
              void send(CONTINUATION_PROMPT,{quickRefine:true,continuationModel:original.id});
            }}
            onQuickRefine={(inst) => void send(inst,{quickRefine:true})}
            onForkMessage={onForkMessage}
            onFeedback={(message,vote)=>{
              if(!activeChat||busy)return;
              updateChat(activeChat.id,c=>({...c,updatedAt:Date.now(),messages:c.messages.map(m=>m.id===message.id?{...m,feedback:m.feedback===vote?undefined:vote}:m)}));
            }}
            onOpenCanvas={openMessageCanvas}
          />

          {reconnect&&!busy&&<div role="status" style={{padding:8,textAlign:"center"}}>
            Yanıt durumu doğrulanamadı.{" "}
            <button type="button" onClick={retryConnection}>
              Yeniden bağlan
            </button>
          </div>}
          <Composer
            area={area}
            input={input}
            onInputChange={setInput}
            onSubmit={()=>allowSubmit(submitComposer)}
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
        {(!currentDock||mini)&&area==="work"&&canvasDoc && (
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

      {liveVoiceOpen&&<LiveVoiceModal
        open={liveVoiceOpen}
        onClose={() => setLiveVoiceOpen(false)}
        onSendVoiceMessage={(transcript, voiceLanguage, signal, onVoiceProgress) => send(transcript, { liveVoice: true, voiceLanguage, signal, onVoiceProgress })}
      />}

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
          onClearAllChats={onClearAllChats}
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
