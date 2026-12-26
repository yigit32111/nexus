import type {SupabaseClient,User} from "@supabase/supabase-js";
import {readCloudChatHistory} from "./cloud-history";

async function readAccount(supabase:SupabaseClient,id:string,signal:AbortSignal){
  const [cloudChatResult, projectResult, cloudPrefsResult, statusResponse, modelResponse] = await Promise.all([
    readCloudChatHistory(supabase, id, signal),
    supabase.from("nexus_projects").select("id,name").eq("user_id", id)
      .order("created_at", { ascending: false }).limit(100).abortSignal(signal),
    supabase.from("nexus_user_settings").select("user_id,prefs,updated_at").eq("user_id", id)
      .abortSignal(signal).maybeSingle(),
    fetch("/api/status", { cache: "no-store", signal }).catch(() => null),
    fetch("/api/models", { cache: "no-store", signal }).catch(() => null),
  ]);
  return {cloudChatResult,projectResult,cloudPrefsResult,statusResponse,modelResponse};
}

type SessionEvents={
  onReset:(hasSession:boolean)=>void;
  onAnonymous:()=>void;
  onUser:(user:User)=>void;
  onReady:(id:string,bundle:Awaited<ReturnType<typeof readAccount>>,signal:AbortSignal)=>Promise<void>;
  onFailure:()=>void;
};

export function watchAccount(supabase:SupabaseClient,events:SessionEvents){
    const controller = new AbortController();
    const { signal } = controller;
    let verifiedAccountId: string | undefined;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (signal.aborted || event === "INITIAL_SESSION") return;
      if (event !== "SIGNED_OUT" && (!verifiedAccountId || session?.user.id === verifiedAccountId)) return;
      controller.abort();
      events.onReset(Boolean(session));
    });
    async function init(){
      const { data, error } = await supabase.auth.getUser();
      if (signal.aborted) return;
      if (error || !data.user) {
        events.onAnonymous();
        return;
      }
      const id=data.user.id;
      verifiedAccountId=id;
      events.onUser(data.user);
      const bundle=await readAccount(supabase,id,signal);
      if(!signal.aborted)await events.onReady(id,bundle,signal);
    }
    void init().catch(()=>{if(!signal.aborted)events.onFailure();});
    return () => {
      controller.abort();
      subscription.unsubscribe();
    };
}
