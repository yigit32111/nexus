import {memoryLines,summaryRestricted} from "../workspace/memory-consent.ts";
import type {Chat,Prefs,Message,ModelInfo,MemoryItem,Gem,UploadAttachment} from "../../types/nexus";
import type {AccountPlan} from "../core/account-bootstrap";
import type {ChatSpendingPreference} from "../core/chat-spending";
import type {VoiceLanguage} from "../core/speech";
import type {WorkspaceArea} from "../workspace/student-workspace";
import {wireChatMessages} from "./stream-message-state.ts";

export type ChatSendOptions={regenerateFrom?:Message[];editIndex?:number;liveVoice?:boolean;voiceLanguage?:VoiceLanguage;signal?:AbortSignal;onVoiceProgress?:(text:string)=>void;quickRefine?:boolean;continuationModel?:string};
type RequestInput={
  activeChat:Chat; prefs:Prefs; outgoing:Message[]; approvedMemory:MemoryItem[];
  area:WorkspaceArea; userId:string; requestModel:string; requestModelInfo?:ModelInfo;
  spendingChoice:ChatSpendingPreference; planStatus:AccountPlan|null; extraAccount:string;
  activeGem?:Gem; semanticImageRouting:boolean; selectedFiles:UploadAttachment[]; opts?:ChatSendOptions;
};

// Serialize the existing wire contract without changing authorization or dispatch.
export function buildChatRequest({activeChat,prefs,outgoing,approvedMemory,area,userId,requestModel,requestModelInfo,spendingChoice,planStatus,extraAccount,activeGem,semanticImageRouting,selectedFiles,opts}:RequestInput){
  const supportsTemp =
    !requestModelInfo?.supportedParameters?.length ||
    requestModelInfo.supportedParameters.includes("temperature");

  return {
      stream: true,
      semanticImageRouting,
      messages:wireChatMessages(outgoing),
      memory: prefs.cloudMemory!==true && prefs.memoryMode !== "off" && !activeChat.projectId ? memoryLines(approvedMemory,outgoing.at(-1)?.content??"").join("\n") : "",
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
        ...(prefs.memoryForgetBefore?{memoryForgetBefore:prefs.memoryForgetBefore}:{}),
        ...(summaryRestricted(outgoing,prefs)?{skipHistorySummary:true}:{}),
        ...(prefs.projectResearch===true?{projectResearch:true}:{}),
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
}
