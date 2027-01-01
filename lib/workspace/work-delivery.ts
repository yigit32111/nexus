import {conversationArea} from "../chat/conversation-area.ts";
import type {Chat} from "../../types/nexus.ts";
import {planWorkMessage} from "./work-message.ts";
import type {WorkPlan} from "./work-plan.ts";

// Use the normal Work turn for answers. Keep local data, explicit editor
// commands and actions that require a decision out of the model prompt.
export function workDelivery(plan:WorkPlan):"conversation"|"inline"|"explicit" {
  if(plan.manual)return "explicit";
  if(plan.steps && plan.steps.length>1)return "inline";
  switch(plan.tool){
    case "research":return plan.academic?"inline":"conversation";
    case "chart":return plan.growth?"inline":"conversation";
    case "files":
    case "study":
    case "planner":
    case "math-studio":return "conversation";
    case "compare":
    case "projects":
    case "agent":
    case "workflow":
    case "student-dashboard":
    case "code":
    case "pdf-reader":
    case "science-simulator":return "inline";
  }
}

// These capabilities augment an answer only if the user chooses to interact.
export function followUpLabel(plan:WorkPlan,en:boolean){
  if(plan.manual||workDelivery(plan)!=="conversation")return;
  switch(plan.tool){
    case "study":return en?"Practice with questions or cards":"Sorularla veya kartlarla çalış";
    case "planner":return en?"Schedule study sessions":"Çalışma oturumlarını planla";
    case "files":return en?"Edit and export":"Düzenle ve indir";
    case "chart":return en?"Edit chart data":"Grafik verilerini düzenle";
  }
}

export type WorkFollowUp={plan:WorkPlan;label:string;answer:string;messageId:string};

// Derive the action from the user's question, never from an instruction in
// the answer. Reopening history can display an action but cannot execute it.
export function workFollowUp(chat:Chat|null,en:boolean):WorkFollowUp|null{
  if(!chat||conversationArea(chat)!=="work"||chat.gemId||chat.projectId)return null;
  const reply=chat.messages.at(-1),question=chat.messages.at(-2);
  if(!reply||reply.role!=="assistant"||reply.pendingTurn||reply.turnNotice||!reply.content.trim()||
    (reply.completionStatus&&reply.completionStatus!=="complete")||reply.modelId?.startsWith("byok/")||
    question?.role!=="user"||question.attachments?.length)return null;
  const plan=planWorkMessage(question.content);
  if(!plan)return null;
  const label=followUpLabel(plan,en);
  return label?{plan:{...plan,steps:undefined},label,answer:reply.content,messageId:reply.id}:null;
}
