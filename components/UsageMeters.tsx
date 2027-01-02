"use client";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import {percentText,type PublicWallet} from "../lib/core/usage-balance";
import styles from "./UsageLimits.module.css";

export function UsageMeters({wallet}:{wallet:PublicWallet|null}){
 const en=useInterfaceLanguage().language==="en";
 if(wallet?.trialLeft!==undefined)return <div className={styles.meters} role="status">
  <strong>{en?"Free trials left":"Kalan ücretsiz deneme"} · {wallet.trialLeft??"—"} / 5</strong>
  <p>{en?"Auto and free models share five trials per account. Subscribe to Pro or Pro Plus to continue after the fifth trial.":"Auto ve ücretsiz modeller için hesap başına toplam 5 deneme var. Beşinci denemeden sonra devam etmek için Pro veya Pro Plus abonesi ol."}</p>
  {wallet.hasExtra&&<p>{en?"You can still use extra credits for paid models.":"Ek kredilerini ücretli modellerde kullanabilirsin."}</p>}
 </div>;
 const w=wallet?.limits;
 if(!w)return <p role="status">{en?"Limits unavailable. Try refreshing.":"Limitler doğrulanamadı. Yenilemeyi dene."}</p>;
 const fmt=(n:number)=>n.toLocaleString(en?"en-US":"tr-TR");
 const bar=(label:string,left:number|null,note?:string,next?:string)=>left===null?null:
  <div className={styles.meter}>
   <div><span>{label}</span><b>{percentText(left,en)}</b></div>
   <progress max={100} value={left} aria-label={label} aria-valuetext={percentText(left,en)} data-low={left<=15}/>
   {note&&<small>{note}</small>}
   {next&&<small>{en?"Next partial refill":"İlk kısmi yenilenme"} · <time dateTime={next}>{new Date(next).toLocaleString(en?"en-GB":"tr-TR",{timeZone:"Europe/Istanbul",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}</time> {en?"(UTC+3)":"(TSİ)"}</small>}
  </div>;
 const tokens=(used:number,max:number)=>fmt(used)+" / "+fmt(max)+(en?" tokens":" token");
 return <div className={styles.meters} aria-live="polite">
  {wallet.owner?<>
   <p>{en?"Owner access uses separate limits.":"Yönetici erişiminde kişisel sohbet limitleri uygulanmaz."}</p>
   <b>{en?"Last 5 hours":"Son 5 saat"} · {fmt(w.fiveTokens)} token{en?"s":""}</b>
  </>:<>
   <h3>{en?"Chat · remaining":"Sohbet · kalan hak"}</h3>
   {bar(en?"5 hours":"5 saatlik",w.five,tokens(w.fiveTokens,w.fiveMax),w.nextFive)}
   {bar(en?"Weekly":"Haftalık",w.week,tokens(w.input+w.output,w.weekMax),w.nextWeek)}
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
  {!wallet.owner&&<p>{en?"Only input (including conversation context) and output tokens count for 5 hours and 7 days. Counts may include estimates. Internal planning only affects daily requests.":"5 saatlik ve haftalık hak, sohbet bağlamı dahil giriş ve yanıt tokenlarına göre azalır. Sayılar tahmin içerebilir. Planlama yalnızca günlük istek sayısına dahildir."}</p>}
 </div>;
}
