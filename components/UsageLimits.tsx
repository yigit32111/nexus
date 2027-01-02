"use client";
import {useEffect,useRef} from "react";
import {Gauge,X} from "lucide-react";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import {percentText,type UsageBalance} from "../lib/core/usage-balance";
import {UsageMeters} from "./UsageMeters";
import styles from "./UsageLimits.module.css";

type Props={balance:UsageBalance|null};
export function CreditButton({balance,open}:Props&{open:()=>void}){
 const en=useInterfaceLanguage().language==="en";
 const trial=balance?.trialLeft!==undefined;
 const label=trial?(en?"Trials left":"Kalan deneme"):balance?.owner?(en?"Usage":"Kullanım"):(en?"5h chat left":"5 saatlik kalan");
 const value=trial?String(balance?.trialLeft??"—"):balance?.owner?"":percentText(balance?.limits?.five,en);
 return <button type="button" className={styles.credit} onClick={open} aria-haspopup="dialog"
   aria-label={label+" "+value} title={label+" "+value}>
   <Gauge size={15} aria-hidden="true"/><span>{label}</span><b>{value||"↗"}</b>
 </button>;
}
export function UsageLimits({balance,free,close,refresh}:Props&{free:boolean;close:()=>void;refresh:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 const en=useInterfaceLanguage().language==="en";
 useEffect(()=>{
  const dialog=ref.current!;
  dialog.showModal();
  return ()=>dialog.close();
 },[]);
 useEffect(()=>{
  const timer=setInterval(()=>{if(!document.hidden)refresh();},60000);
  return ()=>clearInterval(timer);
 },[refresh]);
 return <dialog className={styles.panel} ref={ref} aria-labelledby="usage-title" onCancel={close}>
  <header><h2 id="usage-title">{balance?.trialLeft!==undefined?(en?"Free trial":"Ücretsiz deneme"):(en?"Usage limits":"Kullanım limitleri")}</h2>
   <button type="button" onClick={close} aria-label={en?"Close":"Kapat"}><X size={20}/></button>
  </header>
  <UsageMeters wallet={balance}/>
  {balance&&balance.trialLeft===undefined&&<p>{free&&!balance.hasExtra
   ?(en?"Paid models are locked. Auto and free models remain available.":"Ücretli modeller kilitli. Auto ve ücretsiz modelleri kullanabilirsin.")
   :(en?"Auto does not spend paid credit. Extra credit requires your approval in chat.":"Auto ücretli hakkını harcamaz. Ek kredi yalnızca sohbette onayladığında kullanılır.")}</p>}
  <footer><button type="button" onClick={refresh}>{en?"Refresh":"Yenile"}</button>
    <a href="/plans">{en?"Plans and credits":"Planlar ve krediler"}</a></footer>
 </dialog>;
}
