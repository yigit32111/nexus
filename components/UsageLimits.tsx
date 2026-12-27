"use client";
import {useEffect,useRef} from "react";
import {Wallet,X} from "lucide-react";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import {creditText,type UsageBalance} from "../lib/core/usage-balance";
import styles from "./UsageLimits.module.css";

type Props={balance:UsageBalance|null};
export function CreditButton({balance,open}:Props&{open:()=>void}){
 const {language}=useInterfaceLanguage();
 const label=language==="en"?"Remaining credit":"Kalan kredi";
 const value=balance?creditText(balance.total,language)+" USD":"—";
 return <button type="button" className={styles.credit} onClick={open} aria-haspopup="dialog"
   aria-label={label+" "+value} title={label+" "+value}>
   <Wallet size={15} aria-hidden="true"/><span>{label}</span><b>{value}</b>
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
 const money=(value:number|null)=>value===null?"—":creditText(value,en?"en":"tr")+" USD";
 const row=(label:string,value:number|null)=><div><dt>{label}</dt><dd>{money(value)}</dd></div>;
 return <dialog className={styles.panel} ref={ref} aria-labelledby="usage-title" onCancel={close}>
  <header><h2 id="usage-title">{en?"Usage limits":"Kullanım limitleri"}</h2>
   <button type="button" onClick={close} aria-label={en?"Close":"Kapat"}><X size={20}/></button>
  </header>
  {balance?<><section aria-live="polite">
   <span>{en?"Available credit":"Kullanılabilir kredi"}</span>
   <strong>{money(balance.total)}</strong>
  </section>
  <dl>
   {row(en?"Monthly plan allowance":"Aylık üyelik kredisi",balance.monthlyAllowance)}
   {row(en?"Monthly credit left":"Aylık kalan kredi",balance.monthly)}
   {row(en?"Extra credit left":"Kalan ek kredi",balance.extra)}
   {row(en?"Pending usage":"Bekleyen kullanım",balance.pending)}
  </dl>
  <p>{free&&balance.extra===0
   ?(en?"Paid models are locked. Auto and free models remain available.":"Ücretli modeller kilitli. Auto ve ücretsiz modelleri kullanabilirsin.")
   :(en?"Monthly credit is used first. Extra credit requires your approval in chat.":"Önce aylık kredi kullanılır. Ek kredi yalnızca sohbette onayladığında harcanır.")}</p>
  {balance.pending>0&&<p>{en?"Pending amounts are already excluded from available credit.":"Bekleyen tutarlar kullanılabilir krediden düşüldü."}</p>}
  </>:<p role="status">{en?"Balance unavailable. Try refreshing.":"Bakiye doğrulanamadı. Yenilemeyi dene."}</p>}
  <footer><button type="button" onClick={refresh}>{en?"Refresh":"Yenile"}</button>
    <a href="/plans">{en?"Plans and credits":"Planlar ve krediler"}</a></footer>
 </dialog>;
}
