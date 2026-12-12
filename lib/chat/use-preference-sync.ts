import {useEffect, type RefObject} from "react";
import type {SupabaseClient} from "@supabase/supabase-js";
import type {Prefs} from "../../types/nexus";
import {preferenceStorageKey} from "../core/account-bootstrap";
import {normalizeChatSpendingPreference, type ChatSpendingPreference} from "../core/chat-spending";

type SyncOptions = {
  prefs: Prefs;
  userId: string;
  loading: boolean;
  prefsLoaded: boolean;
  supabase: SupabaseClient;
  initialPrefs: RefObject<{account:string;value:Prefs} | null>;
  setSavedSpendingChoice: (value: {accountId:string;choice:ChatSpendingPreference}|null) => void;
  setSyncStatus: (message:string) => void;
};

// Keep the spending decision unacknowledged until its own write succeeds.
export function usePreferenceSync({prefs, userId, loading, prefsLoaded, supabase, initialPrefs, setSavedSpendingChoice, setSyncStatus}: SyncOptions) {
  useEffect(() => {
    if (!userId || loading || !prefsLoaded) return;
    try {
      localStorage.setItem(preferenceStorageKey(userId), JSON.stringify(prefs));
    } catch {
      /* ignore */
    }
    if(initialPrefs.current?.account===userId && initialPrefs.current.value===prefs)return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const { error } = await supabase
          .from("nexus_user_settings")
          .upsert(
            { user_id: userId, prefs, updated_at: new Date().toISOString() },
            { onConflict: "user_id" }
          ).abortSignal(controller.signal);
        if(controller.signal.aborted)return;
        if(!error){
          const choice=normalizeChatSpendingPreference(prefs.chatSpendingPreference);
          setSavedSpendingChoice(choice?{accountId:userId,choice}:null);
        }
        setSyncStatus(error ? "Hafıza yerel olarak kaydedildi" : "Hafıza ve ayarlar kaydedildi");
      } catch {
        if (!controller.signal.aborted) setSyncStatus("Ayarlar buluta kaydedilemedi");
      }
    }, 650);
    return () => {controller.abort();window.clearTimeout(timer);};
  }, [prefs, prefsLoaded, userId, loading, supabase, initialPrefs, setSavedSpendingChoice, setSyncStatus]);
}
