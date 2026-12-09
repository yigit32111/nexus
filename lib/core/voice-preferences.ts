import type {VoiceLanguage} from "./speech.ts";

export const VOICE_PAUSE_OPTIONS=[1000,1600,2200] as const;
export type VoicePause=typeof VOICE_PAUSE_OPTIONS[number];
export function voicePause(value:unknown):VoicePause{
 return VOICE_PAUSE_OPTIONS.find(item=>item===value)??1000;
}
type VoiceInfo={name:string;lang:string;voiceURI:string;localService:boolean};
function sameLanguage(a:string,b:string){
 return a.toLowerCase().replaceAll("_","-").split("-")[0]===b.toLowerCase().split("-")[0];
}
export function localVoicesForLanguage<T extends VoiceInfo>(voices:readonly T[],language:VoiceLanguage):T[]{
 const seen=new Set<string>();
 return voices.filter(voice=>{
  if(!voice.localService||!voice.voiceURI||!voice.name||!sameLanguage(voice.lang,language)||seen.has(voice.voiceURI))return false;
  seen.add(voice.voiceURI);return true;
 });
}
/** Device voices only in the explicit picker; automatic may use the browser's default if none exists. */
export function chooseLocalVoice<T extends VoiceInfo>(voices:readonly T[],language:VoiceLanguage,uri?:string):T|undefined{
 const matching=localVoicesForLanguage(voices,language);
 return matching.find(voice=>voice.voiceURI===uri)??matching.find(voice=>voice.lang.toLowerCase()===language.toLowerCase())??matching[0];
}
