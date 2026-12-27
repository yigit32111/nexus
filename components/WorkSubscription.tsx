"use client";
import {useEffect,useRef} from "react";
import {LockKeyhole,X} from "lucide-react";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import styles from "./UsageLimits.module.css";

export function WorkSubscription({close}:{close:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 const en=useInterfaceLanguage().language==="en";
 useEffect(()=>{
  const el=ref.current!;
  el.showModal();
  return ()=>el.close();
 },[]);
 return <dialog ref={ref} className={styles.panel} aria-labelledby="work-lock" aria-describedby="work-reason" onCancel={close}>
  <header><LockKeyhole size={20}/><button type="button" aria-label={en?"Close":"Kapat"} onClick={close}><X size={20}/></button></header>
  <h2 id="work-lock">{en?"Work mode requires a subscription":"Çalışma modu için abonelik gerekiyor"}</h2>
  <p id="work-reason">{en?"Choose Pro or Pro Plus to use Work mode. Extra credit only unlocks paid chat models.":"Çalışma modunu kullanmak için önce Pro veya Pro Plus’a abone olmalısın. Ek krediyle ücretli modelleri Sohbet modunda kullanabilirsin."}</p>
  <footer><button type="button" onClick={close}>{en?"Stay in chat":"Sohbette kal"}</button>
  <a className={styles.subscribe} href="/plans">{en?"View subscriptions":"Abonelikleri gör"}</a></footer>
 </dialog>;
}
