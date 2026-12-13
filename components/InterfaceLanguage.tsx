"use client";
import {createContext,useContext,useCallback,useEffect,useSyncExternalStore,type ReactNode} from "react";
import {INTERFACE_LANGUAGE_KEY,normalizeInterfaceLanguage,interfaceText,type InterfaceLanguage} from "../lib/core/interface-language";
const eventName="nexus-interface-language-change";
let fallback:InterfaceLanguage="tr";
const serverSnapshot=():InterfaceLanguage=>"tr";
function snapshot():InterfaceLanguage {try{return normalizeInterfaceLanguage(window.localStorage.getItem(INTERFACE_LANGUAGE_KEY)??fallback);}catch{return fallback;}}
function subscribe(callback:()=>void){const storage=(event:StorageEvent)=>{if(event.key===INTERFACE_LANGUAGE_KEY||event.key===null){fallback="tr";callback();}};window.addEventListener("storage",storage);window.addEventListener(eventName,callback);return()=>{window.removeEventListener("storage",storage);window.removeEventListener(eventName,callback);};}
function setLanguage(value:InterfaceLanguage){fallback=normalizeInterfaceLanguage(value);try{window.localStorage.setItem(INTERFACE_LANGUAGE_KEY,fallback);}catch{/* In-memory preference remains available. */}window.dispatchEvent(new Event(eventName));}
const LanguageContext=createContext<{language:InterfaceLanguage;t:(text:string)=>string;setLanguage:(value:InterfaceLanguage)=>void}>({language:"tr",t:text=>text,setLanguage:()=>{}});
export function InterfaceLanguageProvider({children}:{children:ReactNode}){
 const language=useSyncExternalStore(subscribe,snapshot,serverSnapshot);
 const t=useCallback((text:string)=>interfaceText(language,text),[language]);
 useEffect(()=>{document.documentElement.lang=language;},[language]);
 return <LanguageContext.Provider value={{language,t,setLanguage}}>{children}</LanguageContext.Provider>;
}
export function useInterfaceLanguage(){return useContext(LanguageContext);}
export function LanguageSwitch(){const {language,t,setLanguage}=useInterfaceLanguage();return <div className="nexus-language-switch" role="group" aria-label={t("Arayüz dili")}><button type="button" lang="tr" aria-label="Türkçe" aria-pressed={language==="tr"} onClick={()=>setLanguage("tr")}>TR</button><button type="button" lang="en" aria-label="English" aria-pressed={language==="en"} onClick={()=>setLanguage("en")}>EN</button></div>;}

/** Server components may render fixed, non-interactive interface copy. */
export function InterfaceText({text}:{text:string}){const {t}=useInterfaceLanguage();return <>{t(text)}</>;}
