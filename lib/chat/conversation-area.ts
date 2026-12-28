import type {Chat,Message} from "../../types/nexus";
export type ConversationArea="chat"|"work";
export function validConversationArea(value:unknown):value is ConversationArea{return value==="chat"||value==="work";}
export function messageConversationArea(messages:unknown):ConversationArea|undefined{
 if(!Array.isArray(messages)||!messages.length||!messages[0]||typeof messages[0]!=="object")return undefined;
 const area=messages[0].workspaceArea;return validConversationArea(area)?area:undefined;
}
export function conversationArea(chat:Pick<Chat,"area"|"messages"|"projectId">):ConversationArea{
 return validConversationArea(chat.area)?chat.area:messageConversationArea(chat.messages)??(chat.projectId?"work":"chat");
}
export function persistConversationArea(messages:Message[],area:ConversationArea):Message[]{
 if(!messages.length)return messages;
 return messages.map((message,i)=>i===0?{...message,workspaceArea:area}:message.workspaceArea?{...message,workspaceArea:undefined}:message);
}
export function conversationsInArea(chats:readonly Chat[],area:ConversationArea):Chat[]{
 return chats.filter(chat=>conversationArea(chat)===area);
}
export function chooseAreaChat(chats:readonly Chat[],area:ConversationArea,preferred?:string):Chat|undefined{
 const matching=conversationsInArea(chats,area).filter(chat=>!chat.archived);
 return matching.find(chat=>chat.id===preferred)??matching[0];
}

/** Preserve shared links, query flags and fragments when restoring the active area. */
export function workspaceAreaPath(href:string,area:ConversationArea){
  const url=new URL(href);
  if(area==="work")url.searchParams.set("mode","work");
  else {
    url.searchParams.delete("mode");
    if(url.pathname==="/workspace"||url.pathname==="/workspace/")url.pathname="/";
  }
  return url.pathname+url.search+url.hash;
}

export function syncWorkspaceArea(area:ConversationArea){
  window.history.replaceState(window.history.state,"",workspaceAreaPath(window.location.href,area));
}

export function deletionTargets(chats:readonly Chat[],scope:ConversationArea|"all",removed:ReadonlySet<string>){
  if(scope!=="all"&&!validConversationArea(scope))return [];
  return chats.filter(chat=>chat.id&&!removed.has(chat.id)&&(scope==="all"||conversationArea(chat)===scope));
}
