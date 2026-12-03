import {isContinuationPrompt} from "../chat/completion-state.ts";
type Turn={role:string;content:unknown};
const normalize=(s:string)=>s.toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"").replace(/[.!?]+$/u,"").trim();
const quickRefinements=new Set([
 "son yanitini daha kisa ve maddeler halinde ozetle",
 "son yanitini daha detayli, orneklerle ve adim adim genislet",
 "son yanitini hic teknik terim bilmeyen birine anlatir gibi sadelestir",
]);
/** Recognize local answer edits only when an assistant answer is present. */
export function isLocalAnswerRefinement(turns:readonly Turn[]){
 const last=turns.at(-1),previous=turns.at(-2);
 if(last?.role!=="user"||typeof last.content!=="string"||previous?.role!=="assistant"||typeof previous.content!=="string"||!previous.content.trim())return false;
 const q=normalize(last.content);
 if(isContinuationPrompt(last.content)||quickRefinements.has(q))return true;
 return /^(?:son yanitini |onceki yaniti |bu yaniti |cevabini |bunu )?(?:daha (?:detayli|ayrintili|kisa|basit|sade|uzun)(?: (?:anlat|acikla|yaz|yap|genislet|ozetle))?|orneklerle acikla|adim adim (?:anlat|acikla))$/u.test(q);
}
/** The idiom 'step by step' is not the first-person noun 'my name'. */
export function privacyIntentText(normalized:string){return normalized.replace(/\badim\s+adim\b/gu,"asama asama");}
