import {trialNotice} from "../core/usage-balance";
import {quickOptions,quickTurnOptions} from "../cache/preferences";
import {personalTarget,names,messages} from "../ai/types";
import {wireChatMessages} from "./stream-message-state";
import {CHAT_ACCOUNT_HEADER} from "./turn-ownership";
import type {RefObject} from "react";
import type {Chat,Gem,Message,MemoryItem,MemoryCategory} from "../../types/nexus";
import type {WorkspaceArea} from "../workspace/student-workspace";
import type {WorkspaceSession} from "./use-workspace-session";
import type {WorkspaceAttachments} from "./use-workspace-chats";
import type {WorkspaceTurns} from "./use-workspace-turns";
import {createImageTool,type useImagePreviews} from "./workspace-image";
import {uid,detectMemoryCandidates} from "../nexus-utils";
import {normalizeChatSpendingPreference} from "../core/chat-spending";
import {memoryCommand,temporaryMemory,temporaryMemoryKey} from "../workspace/memory-lifecycle";
import {persistConversationArea} from "./conversation-area";
import {titleForTurn} from "./chat-title";
import {createWorkspaceStream} from "./workspace-stream";
import {handleStreamFailure} from "./workspace-errors";
import {recordChatUsage} from "./usage-counters";
import {imageCreationPrompt} from "./tool-intent";
import {canRestoreAttachmentDraft, needsAttachmentReupload} from "./attachment-draft";
import {prepareOutgoingTurn} from "./stream-message-state";
import {decodeTurnSnapshot, followChatTurn, turnMessage, validTurnId, validTurnChatId, type TurnSnapshot} from "./resumable-turn";
import {RecoveryUnavailable} from "./recovery";
import {buildChatRequest, type ChatSendOptions} from "./chat-request";
import {storeChatDrafts} from "./use-chat-history";

export type RecoveryTarget={account:string;chat:string;epoch:number;assistantId:string};
type SendOptions={
  session:WorkspaceSession;
  turns:WorkspaceTurns;
  area:WorkspaceArea;
  activeChat:Chat|null;
  busy:boolean;
  previews:ReturnType<typeof useImagePreviews>;
  attachments:WorkspaceAttachments;
  approvedMemory:MemoryItem[];
  effectiveModelId:string;
  extraAccount:string;
  activeGem?:Gem;
  forwardWorkDraft:RefObject<{id:string;text:string}|null>;
  addMemory:(text:string,category:MemoryCategory,approved?:boolean)=>void;
  speakReply:(text:string,sourceCount:number)=>void;
  setRecovery:(target:RecoveryTarget)=>void;
  setNotice:(message:string)=>void;
  openMemory:()=>void;
  createChat:()=>void;en:boolean;personalReady:boolean;
};

// Capture a single committed view of the composer. Check refs again at each
// asynchronous boundary where ownership may have changed.
export function createWorkspaceSender({
  session,turns,area,activeChat,busy,previews,attachments,approvedMemory,effectiveModelId,
  extraAccount,activeGem,forwardWorkDraft,addMemory,speakReply,setRecovery,setNotice,openMemory,createChat,en,personalReady,
}:SendOptions){
  const {userId,history,dictation,prefs,setPrefs,prefsLoaded,models,planStatus,
    savedSpendingChoice,setShowSpendingChoice,canvasAccountRef}=session;
  const {activeId,composer,setChats,patchMessages,updateChat,adoptServerChat,markDirty,chatWrites,
    pendingChatDrafts,currentWriteVersion,removedIds}=history;
  const {input,editingMessageId}=composer;
  const {cancelDictation}=dictation;
  const {turnReady,abortRef,serverTurnRef,cancelServerTurn,setReconnect,setTurnReady,setBusy,setStreamingMessageId}=turns;
  const {files,setFiles,attachmentEpochRef,attachmentTargetRef,attachmentReadRef}=attachments;
  const generateChatImage = createImageTool({
    session, previews, activeChat, busy, files, abortRef, setBusy, setStreamingMessageId, setNotice,
  });

  function recordUsage(model:string,promptTokens:number,completionTokens:number) {
    const today = new Date().toISOString().slice(0, 10);
    setPrefs(p=>recordChatUsage(p,model,promptTokens,completionTokens,today));
  }

  return async function send(
    text?: string,
    opts?: ChatSendOptions
  ): Promise<string> {
    if(!userId||canvasAccountRef.current!==userId)return "";
    if(attachmentReadRef.current){setNotice("Dosya hazırlanıyor.");return "";}
    if(!turnReady){setNotice("Önce sunucu yanıt durumu doğrulanıyor.");return "";}
    const rawContent = (text ?? input).trim();
    if ((!rawContent && !files.length && !opts?.regenerateFrom) || busy || abortRef.current || !activeChat || opts?.signal?.aborted) return "";

    const targetChatId = activeChat.id;
    const requestModel=opts?.continuationModel||effectiveModelId;
    const personal=personalTarget(requestModel);
    if(requestModel.startsWith("byok/")&&(!personal||!personalReady)){
      setNotice(messages.CONNECTION_DISABLED[en?1:0]);return "";
    }
    if(!personal && session.credits?.accountId===userId && session.credits.trialLeft===0 &&
       !(requestModel!=="auto"&&session.credits.hasExtra&&extraAccount===userId&&models.some(m=>m.id===requestModel&&!m.free))){
      setNotice(trialNotice);
      void session.refreshUsage();
      return "";
    }
    const transfer=Boolean(personal||activeChat.messages.some(m=>m.modelId?.startsWith("byok/")));
    if((personal&&(area==="work"||activeGem||activeChat.projectId||opts?.liveVoice))||(transfer&&files.length)){
      setNotice(messages.UNSUPPORTED_CAPABILITY[en?1:0]);return "";
    }
    let consent:"history"|"latest"="latest";
    if(transfer){
      if(document.querySelector("dialog.personal-consent"))return "";
      const {chooseContext}=await import("../ai/consent");
      if(document.querySelector("dialog.personal-consent")||canvasAccountRef.current!==userId)return "";
      const choice=await chooseContext(personal?names[personal.provider]:"NEXUS · OpenRouter",en);
      if(choice==="cancel"||abortRef.current||canvasAccountRef.current!==userId||attachmentTargetRef.current.chat!==targetChatId)return "";
      if(choice==="new"){createChat();return "";}
      consent=choice;
    }
    const privateTurn=transfer||temporaryMemory(temporaryMemoryKey(userId,targetChatId));
    if(!opts&&!files.length&&memoryCommand(rawContent)){openMemory();return "";}
    const fromComposer=text===undefined&&!opts?.regenerateFrom&&!opts?.liveVoice;
    if(!fromComposer&&!opts?.liveVoice&&(files.length||editingMessageId)){
      setNotice("Önce dosya ekleme veya mesaj düzenleme işlemini tamamla.");return "";
    }
    // Only a fresh, explicit typed creation request can invoke the paid image tool.
    // Never create an image from an assistant reply, a regeneration, voice or an attachment.
    const imagePrompt=imageCreationPrompt(rawContent);
    const semanticImageRouting=area==="work"&&text===undefined&&!files.length&&!editingMessageId&&!transfer&&opts?.editIndex===undefined&&!opts?.liveVoice&&!opts?.quickRefine&&!opts?.regenerateFrom&&!opts?.continuationModel;
    if(area==="chat"&&(files.length||imagePrompt)&&!opts?.liveVoice){forwardWorkDraft.current={id:activeId,text:input};setNotice("Dosya analizi ve görsel üretimi için Çalışma moduna geç.");return "";}
    if(area==="work"&&imagePrompt&&!files.length&&text===undefined&&!opts?.liveVoice&&!opts?.quickRefine&&!opts?.regenerateFrom&&!opts?.continuationModel){
      if(opts?.editIndex!==undefined||editingMessageId){
        setNotice("Yeni görsel oluşturmak için dosyaları kaldır ve mesaj düzenlemesini bitir.");return "";
      }
      await generateChatImage(imagePrompt,rawContent);return "";
    }

    if(!prefsLoaded){setNotice("Ayarlar yüklenmeden mesaj gönderilemez.");return "";}
    const spendingChoice=normalizeChatSpendingPreference(prefs.chatSpendingPreference);
    if(!spendingChoice&&!personal){setShowSpendingChoice(true);return "";}
    const requestModelInfo=models.find(m=>m.id===requestModel);
    if(!personal&&spendingChoice==="account_budget"&&requestModel!=="auto"&&requestModelInfo?.free!==true&&
      (savedSpendingChoice?.accountId!==userId||savedSpendingChoice.choice!==spendingChoice)){
      setNotice("Harcama tercihi henüz buluta kaydedilmedi. Ayarlar kaydedildikten sonra gönder veya standart istek sınırını seç.");return "";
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
    const excludeMemory=privateTurn||prefs.memoryMode==="off";
    const outgoing=prepared.outgoing.map((m,index)=>excludeMemory&&index===prepared.outgoing.length-1&&m.role==="user"
      ?{...m,memoryExcluded:true}:m.pendingTurn?{...m,pendingTurn:undefined,completionStatus:"interrupted" as const}:m);

    if (!privateTurn && !opts?.regenerateFrom && prefs.cloudMemory!==true && prefs.memoryMode === "hybrid" && !activeChat.projectId) {
      const candidates = detectMemoryCandidates(userText, prefs.autoMemoryExtract);
      for (const c of candidates) {
        addMemory(c.text, c.category, false);
      }
    }

    const assistantId = uid();
    const initialAssistant: Message = {
      id: assistantId,
      ...(personal?{modelId:requestModel}:{}),
      ...(excludeMemory?{memoryExcluded:true}:{}),
      role: "assistant",
      content: "",
      reasoning: "",
      createdAt: Date.now(),
    };

    const durable=!transfer&&!opts?.liveVoice&&!selectedFiles.length&&!activeChat.localReason&&validTurnId(assistantId)&&validTurnChatId(targetChatId)&&outgoing.at(-1)?.role==="user";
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
      setNotice, recordUsage:personal?()=>{}:recordUsage, restoreAttachments,
    });
    const {state, batcher} = stream;

    try {
      const visible=transfer?wireChatMessages(outgoing):[];
      const shared=consent==="history"?visible:visible.slice(-1);
      const quick=quickOptions(userId);
      const requestBody=personal?{stream:true,model:requestModel,messages:shared,consent,recipient:personal.provider,
        personalRequestId:assistantId,language:en?"en":"tr",funding:"personal_api"}:transfer?
        {stream:true,model:requestModel,messages:shared,preferences:{memoryMode:"off",historyRecall:false,cloudMemory:false,skipResponseCache:true}}:buildChatRequest({activeChat,prefs:privateTurn?{...prefs,memoryMode:"off",historyRecall:false,cloudMemory:false,openaiMemory:false,projectResearch:false}:prefs,outgoing,approvedMemory,area,userId,requestModel,requestModelInfo,spendingChoice:spendingChoice!,planStatus,extraAccount,activeGem,semanticImageRouting,selectedFiles,opts});
      if(!transfer&&requestBody.preferences){
        if(quick.fresh)requestBody.preferences.skipResponseCache=true;
        if(!privateTurn&&area==="chat"&&!selectedFiles.length&&!activeChat.projectId&&!activeChat.gemId&&!activeGem&&
           opts?.editIndex===undefined&&!editingMessageId&&!opts?.regenerateFrom&&!opts?.continuationModel&&!opts?.quickRefine&&!opts?.liveVoice)
          Object.assign(requestBody.preferences,quickTurnOptions(quick));
      }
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
          const start=await fetch("/api/chat/turns",{method:"POST",headers:{"Content-Type":"application/json",[CHAT_ACCOUNT_HEADER]:userId},signal:AbortSignal.any([controller.signal,AbortSignal.timeout(45000)]),body:JSON.stringify({id:assistantId,chat:pending,request:{...requestBody,messages:undefined},expected})});
          const body=await start.json().catch(()=>null);
          if(start.ok)initial=decodeTurnSnapshot(body,userId);
          else if(start.status>=400&&start.status<500){rejected=true;throw Error(typeof body?.error==="string"?body.error:"Yanıt sunucuda başlatılamadı.");}
        }catch(e){if(rejected||controller.signal.aborted)throw e;setNotice("Sunucu kaydı kontrol ediliyor; istek yeniden gönderilmiyor.");}
        const final=await followChatTurn({account:userId,id:assistantId,signal:controller.signal,initial,observe:s=>{
          serverTurn.accepted=true;
          if(s.chat)adoptServerChat(s.chat,assistantId,userId);
          if(serverTurn.stopRequested&&s.job?.status==="running"&&!serverTurn.cancelling)void cancelServerTurn(serverTurn);
        },onConnectionLost:()=>setNotice("Bağlantı kesildi; sunucudaki yanıt yeniden kontrol ediliyor.")});
        if(controller.signal.aborted||canvasAccountRef.current!==userId)return "";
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
      const res=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json",[CHAT_ACCOUNT_HEADER]:userId},signal:AbortSignal.any([controller.signal,AbortSignal.timeout(605000)]),body:JSON.stringify(requestBody)});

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
      if(canvasAccountRef.current!==userId)return "";
      if(personal&&fromComposer&&!state.content&&attachmentTargetRef.current.chat===targetChatId)composer.restoreRejected(input);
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
      if(!personal&&canvasAccountRef.current===userId){
        if(requestModel==="auto"||requestModelInfo?.free===true)void session.refreshUsage();
        else void session.refreshModels();
      }
      opts?.signal?.removeEventListener("abort", cancelVoiceRequest);
      batcher.cancel();
      if(abortRef.current===controller){abortRef.current=null;serverTurnRef.current=null;setBusy(false);setStreamingMessageId(null);}
      if(!durable&&canvasAccountRef.current===userId)markDirty(targetChatId);
    }
  };
}
