"use client";
import {useEffect} from "react";
import {usePathname,useRouter} from "next/navigation";
import {createClient} from "../utils/supabase/client";
import {createPresencePulse,PRESENCE_INTERVAL_MS} from "../lib/core/presence-pulse";

export function Presence(){
  const path=usePathname();
  const router=useRouter();
  useEffect(()=>{
    if (!["/", "/workspace", "/admin"].includes(path)) return;
    const db=createClient();
    const {pulse,stop}=createPresencePulse({
      visible:()=>document.visibilityState==="visible",
      now:()=>performance.now(),
      hasSession:async()=>{const {data,error}=await db.auth.getSession();return !error&&Boolean(data.session);},
      touch:async()=>{const {error}=await db.rpc("nexus_touch_presence");return !error;},
      onSuccess:()=>{if(path==="/admin")router.refresh();}
    });
    void pulse();
    const timer=window.setInterval(pulse,PRESENCE_INTERVAL_MS);
    document.addEventListener("visibilitychange",pulse);
    return ()=>{stop();clearInterval(timer);document.removeEventListener("visibilitychange",pulse);};
  },[path,router]);
  return null;
}
