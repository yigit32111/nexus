import {boundedHistoryText} from "./completion-state.ts";
/** Chat request boundary. Only the most recent 32 text messages are forwarded.
 * Do not trust client-supplied system or tool roles.
 */
export type ChatTextMessage={role:"user"|"assistant";content:string};
export type ValidChatHistory={ok:true;messages:ChatTextMessage[];lastUserIndex:number;latestUserQuery:string};
export type InvalidChatHistory={ok:false;error:string;status:400};
const invalid=(error:string):InvalidChatHistory=>({ok:false,error,status:400});
export function parseChatHistory(value:unknown):ValidChatHistory|InvalidChatHistory{
 if(!Array.isArray(value)||value.length===0||value.length>50)return invalid("Mesaj geçmişi geçersiz. En fazla 50 mesaj gönderilebilir.");
 const messages:ChatTextMessage[]=[];
 let lastUserIndex=-1;
 for(const item of value.slice(-32)){
  if(!item||typeof item!=="object"||(item.role!=="user"&&item.role!=="assistant")||typeof item.content!=="string")return invalid("Mesaj geçmişinde geçersiz bir kayıt var.");
  if(item.role==="user")lastUserIndex=messages.length;
  messages.push({role:item.role,content:boundedHistoryText(item.role,item.content)});
 }
 if(lastUserIndex<0)return invalid("En az bir kullanıcı mesajı gerekli.");
 return {ok:true,messages,lastUserIndex,latestUserQuery:messages[lastUserIndex].content};
}
