import {useEffect,type RefObject,type Dispatch,type SetStateAction} from "react";
import type {SupabaseClient} from "@supabase/supabase-js";
import type {Prefs} from "../../types/nexus";
import {preferenceStorageKey} from "../core/account-bootstrap";
import {normalizeChatSpendingPreference,type ChatSpendingPreference} from "../core/chat-spending";
import {readPreferences,savePreferences,reconcilePreferences,type PreferenceSnapshot} from "./preference-state";

type SyncOptions={
  prefs:Prefs;
  userId:string;
  loading:boolean;
  prefsLoaded:boolean;
  supabase:SupabaseClient;
  initialPrefs:RefObject<PreferenceSnapshot|null>;
  replacePrefs:Dispatch<SetStateAction<Prefs>>;
  setSavedSpendingChoice:(value:{accountId:string;choice:ChatSpendingPreference}|null)=>void;
  setSyncStatus:(message:string)=>void;
};

// A cloud write always refers to an observed revision. A theme change must
// never revive a deleted memory or acknowledge an unconfirmed budget choice.
export function usePreferenceSync({prefs,userId,loading,prefsLoaded,supabase,initialPrefs,replacePrefs,setSavedSpendingChoice,setSyncStatus}:SyncOptions){
  useEffect(()=>{
    const base=initialPrefs.current;
    if(!userId||loading||!prefsLoaded||!base||base.account!==userId)return;
    const controller=new AbortController();
    const active=()=>!controller.signal.aborted&&initialPrefs.current===base;
    if(base.available&&!base.preserveCache){
      try{localStorage.setItem(preferenceStorageKey(userId),JSON.stringify(prefs));}
      catch{setSyncStatus("Yerel ayar önbelleği yazılamadı.");}
    }
    const apply=(snapshot:PreferenceSnapshot,conflict=false)=>{
      if(!active())return;
      // Publish a new identity also after a successful write. This rebinds
      // focus and reconnect listeners to the acknowledged revision.
      if(snapshot.value===prefs)snapshot={...snapshot,value:{...prefs}};
      initialPrefs.current=snapshot;
      const choice=normalizeChatSpendingPreference(snapshot.value.chatSpendingPreference);
      setSavedSpendingChoice(choice?{accountId:userId,choice}:null);
      if(snapshot.value!==prefs)replacePrefs(current=>current===prefs?snapshot.value:
        reconcilePreferences(prefs,current,snapshot.value).merged);
      setSyncStatus(conflict?"Başka cihazdaki değişiklikler korundu. Ayarları kontrol et.":"Hafıza ve ayarlar kaydedildi");
    };
    let pending=false;
    const sync=async()=>{
      if(pending||!active())return;
      pending=true;
      const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(10000)]);
      try{
        if(!base.available||base.value===prefs){
          const latest=await readPreferences(supabase,userId,signal);
          if(!latest.available)throw Error("settings-unavailable");
          if(!base.available||latest.version!==base.version)apply(latest,!base.available&&base.value!==prefs);
          return;
        }
        const result=await savePreferences(supabase,base,prefs,signal);
        apply(result.snapshot,result.conflicted);
      }catch{
        if(active())setSyncStatus("Ayarlar bulutla eşitlenemedi. Bağlantını kontrol et.");
      }finally{pending=false;}
    };
    const refresh=()=>{if(document.visibilityState==="visible")void sync();};
    const timer=base.value!==prefs&&base.available?window.setTimeout(sync,650):undefined;
    window.addEventListener("online",refresh);
    window.addEventListener("focus",refresh);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{
      controller.abort();
      window.clearTimeout(timer);
      window.removeEventListener("online",refresh);
      window.removeEventListener("focus",refresh);
      document.removeEventListener("visibilitychange",refresh);
    };
  },[prefs,prefsLoaded,userId,loading,supabase,initialPrefs,replacePrefs,setSavedSpendingChoice,setSyncStatus]);
}
