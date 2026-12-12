"use client";

import {useEffect} from "react";

export function OfflineNavigation(){
  useEffect(()=>{
    if(process.env.NODE_ENV!=="production"||!("serviceWorker" in navigator)||!window.isSecureContext)return;
    // No forced activation during a conversation. Browser storage policies
    // can disable workers, in which case online navigation still works.
    void navigator.serviceWorker.register("/nexus-offline.js",{scope:"/",updateViaCache:"none"})
      .catch(()=>console.warn("NEXUS offline navigation unavailable"));
  },[]);
  return null;
}
