"use client";
import {useRef,useState} from "react";

type Paddle={
 Environment:{set:(environment:"sandbox")=>void};
 Initialize:(settings:{token:string;eventCallback:(event:{name:string})=>void})=>void;
 Checkout:{open:(options:{transactionId:string;settings?:{allowDiscountCode:boolean}})=>void};
};
async function loadPaddle(nonce:string){
 const win=window as Window & {Paddle?:Paddle};
 if(!win.Paddle)await new Promise<void>((resolve,reject)=>{
  const script=document.createElement("script");
  script.src="https://cdn.paddle.com/paddle/v2/paddle.js";
  script.nonce=nonce;
  script.onload=()=>resolve();
  script.onerror=()=>reject(Error("Paddle ödeme penceresi yüklenemedi."));
  document.head.appendChild(script);
 });
 if(!win.Paddle)throw Error("Paddle yüklenemedi.");
 return win.Paddle;
}

// Paddle.js accepts one initialization per page. Route events to the open offer.
let sdk:Paddle|undefined;
let active:((event:{name:string})=>void)|undefined;
async function transaction(live:boolean,id?:string,extra=false,plus=false){
 const response=await fetch("/api/billing/checkout?offer="+(live?(extra?"extra":plus?"plus":"pro"):"paddle-sandbox")+(id?"&transaction="+encodeURIComponent(id):""),{
  method:"POST",cache:"no-store",signal:AbortSignal.timeout(15000)
 });
 const result=await response.json().catch(()=>null);
 if(!response.ok||!result?.transactionId)throw Error(result?.error||"İşlem alınamadı.");
 return result;
}
export function PaddleCheckout({nonce,token,live=false,extra=false,plus=false}:{nonce:string;token:string;live?:boolean;extra?:boolean;plus?:boolean}){
 const current=useRef("");
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [pending,setPending]=useState(false);
 async function verify(){
  setBusy(true);
  try{
   const result=await transaction(false,current.current);
   setPending(!result.completed);
   setMessage(result.completed?"Sandbox ödemesini sunucu doğruladı. Gerçek bakiye değişmedi.":"Paddle işlemi henüz tamamlamadı. Biraz sonra tekrar kontrol et.");
  }catch{setPending(true);setMessage("İşlem doğrulanamadı. Tekrar kontrol et.");}
  finally{setBusy(false);}
 }
 async function open(){
  if(active)return;
  active=event=>{
   if(event.name==="checkout.completed"){
    if(live){
     setMessage(extra?"Ödeme alındı. Sunucu onayından sonra bakiyeni kontrol et.":"Ödeme alındı. Sunucu onayından sonra üyeliğini görmek için sayfayı yenile.");
     setPending(true);setBusy(false);
    }else{setPending(true);void verify();}
   }
   if(["checkout.closed","checkout.error","checkout.completed"].includes(event.name)){
    active=undefined;
    if(event.name!=="checkout.completed")setBusy(false);
   }
   if(event.name==="checkout.error")setMessage("Paddle ödeme ekranı açılamadı.");
  };
  setBusy(true);setMessage("");
  try{
   if(!sdk){
    const paddle=await loadPaddle(nonce);
    if(!live)paddle.Environment.set("sandbox");
    paddle.Initialize({token,eventCallback:event=>active?.(event)});
    sdk=paddle;
   }
   const result=await transaction(live,undefined,extra,plus);
   current.current=result.transactionId;
   sdk.Checkout.open({transactionId:current.current,settings:{allowDiscountCode:false}});
  }catch(error){active=undefined;setBusy(false);setMessage(error instanceof Error?error.message:"İşlem başlatılamadı.");}
 }
 return <><button type="button" className="plans-action plans-primary" disabled={busy} onClick={pending?(live?()=>location.reload():verify):open}>
  {busy?"Bekleniyor…":pending?(live?(extra?"Bakiyeyi kontrol et":"Üyeliği kontrol et"):"İşlemi doğrula"):live?(extra?"Ek kredi al":plus?"Pro Plus üyeliği":"Pro üyeliği"):"Test ödemesini aç"}
 </button><p role="status">{message}</p></>;
}
