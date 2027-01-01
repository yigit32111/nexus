"use client";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import {percentText,type PublicWallet} from "../lib/core/usage-balance";
import styles from "./UsageLimits.module.css";

export function UsageMeters({wallet}:{wallet:PublicWallet|null}){
 const en=useInterfaceLanguage().language==="en";
 const w=wallet?.limits;
 if(!w)return <p role="status">{en?"Limits unavailable. Try refreshing.":"Limitler doğrulanamadı. Yenilemeyi dene."}</p>;
 const fmt=(n:number)=>n.toLocaleString(en?"en-US":"tr-TR");
 const bar=(label:string,left:number|null,note?:string)=>left===null?null:
  <div className={styles.meter}>
   <div><span>{label}</span><b>{percentText(left,en)}</b></div>
   <progress max={100} value={left} aria-label={label} aria-valuetext={percentText(left,en)} data-low={left<=15}/>
   {note&&<small>{note}</small>}
  </div>;
 const tokens=(used:number,max:number)=>fmt(used)+" / "+fmt(max)+(en?" tokens":" token");
 return <div className={styles.meters} aria-live="polite">
  {wallet.owner?<>
   <p>{en?"Owner access uses separate limits.":"Yönetici erişiminde kişisel sohbet limitleri uygulanmaz."}</p>
   <b>{en?"Last 5 hours":"Son 5 saat"} · {fmt(w.fiveTokens)} token{en?"s":""}</b>
  </>:<>
   <h3>{en?"Chat · remaining":"Sohbet · kalan hak"}</h3>
   {bar(en?"5 hours":"5 saatlik",w.five,tokens(w.fiveTokens,w.fiveMax))}
   {bar(en?"Weekly":"Haftalık",w.week,tokens(w.input+w.output,w.weekMax))}
   {bar(en?"Daily requests":"Günlük istekler",w.day,en?"Resets at 00:00 UTC":"Her gün 03.00’te yenilenir (TSİ)")}
  </>}
  <div className={styles.totals}>
   <b>{en?"Last 7 days":"Son 7 gün"} · {fmt(w.input+w.output)} token{en?"s":""}</b>
   <span>{fmt(w.input)} {en?"input":"giriş"} · {fmt(w.output)} {en?"output":"çıkış"}</span>
  </div>
  {wallet.pro&&<>
   <h3>{en?"Paid models · remaining":"Ücretli modeller · kalan hak"}</h3>
   {bar(en?"5 hours":"5 saatlik",w.paidFive)}
   {bar(en?"Weekly":"Haftalık",w.paidWeek)}
   {bar(en?"Monthly":"Aylık",w.month)}
  </>}
  {bar(en?"Extra credit left":"Kalan ek kredi",w.pack)}
  {wallet.pending&&<p>{en?"Pending usage is already deducted.":"Bekleyen kullanımlar kalan haktan düşüldü."}</p>}
  {!wallet.owner&&<p>{en?"The request or token limit reached first applies. Each request expires from the rolling totals after 5 hours and 7 days. Token counts may include estimates.":"İstek veya token sınırından hangisi önce dolarsa o geçerli olur. Her kullanım 5 saat ve 7 gün sonra ilgili hesaptan çıkar. Token sayıları tahmin içerebilir."}</p>}
 </div>;
}
