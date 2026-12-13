"use client";
import {useInterfaceLanguage} from "./InterfaceLanguage";

import {useState} from "react";
import {ArrowRight,Database,Globe,Layers,Network,Search,Sparkles,Workflow} from "lucide-react";
import s from "../app/welcome/landing.module.css";

// Public product illustration: deliberately independent of the private generated graph.
const layers=[
 {id:"interface",title:"Çalışma alanı",icon:Layers,description:"Sohbet, belge ve çalışma araçlarının kullanıcıya sunulduğu katman."},
 {id:"routing",title:"İstek yönetimi",icon:Workflow,description:"Kullanıcı isteğinin ilgili uygulama işlevine yönlendirildiği kavramsal katman."},
 {id:"ai",title:"AI motorları",icon:Sparkles,description:"Seçili yapay zekâ modelleriyle yanıt oluşturma ve işleme."},
 {id:"research",title:"Araştırma",icon:Search,description:"Web kaynaklarıyla desteklenen araştırma işlevleri."},
 {id:"data",title:"Veri katmanı",icon:Database,description:"Hesap tercihleri ve çalışma alanı verilerinin yönetimi."},
 {id:"services",title:"Dış servisler",icon:Globe,description:"Uygulamanın desteklediği harici hizmetleri temsil eden katman."}
] as const;
const links=[["interface","routing"],["routing","ai"],["routing","research"],["routing","data"],["ai","services"],["research","services"]] as const;
type LayerId=typeof layers[number]["id"];
export function FloorplanPreview(){
 const {t}=useInterfaceLanguage();
 const [selected,setSelected]=useState<LayerId>("routing");
 const current=layers.find(layer=>layer.id===selected)!;
 const related=links.filter(([a,b])=>a===selected||b===selected);
 const point=(id:LayerId)=>{const i=layers.findIndex(layer=>layer.id===id);return {x:100+(i%3)*200,y:65+Math.floor(i/3)*130};};
 return <section className={s.floorplan} id="floorplan" aria-labelledby="floorplan-title">
  <div className={s.floorplanIntro}>
   <div className={s.floorplanKicker}><Network size={17}/> NEXUS FLOORPLAN 1.0</div>
   <h2 id="floorplan-title">{t("Sistemin nasıl çalıştığını keşfet.")}</h2>
   <p>{t("Etkileşimli mimari haritasıyla NEXUS'un temel katmanlarını ve aralarındaki bağlantıları incele.")}</p>
   <span className={s.floorplanHint}>{t("Örnek harita · Bir katman seç")}</span>
  </div>
  <div className={s.floorplanDemo}>
   <div className={s.floorplanMap}>
    <svg viewBox="0 0 600 260" preserveAspectRatio="none" aria-hidden="true">
     {links.map(([a,b])=>{const from=point(a),to=point(b);return <line key={a+":"+b} x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="#ffd500" strokeOpacity={a===selected||b===selected?0.85:0.16} strokeWidth="2" vectorEffect="non-scaling-stroke"/>;})}
    </svg>
    <div className={s.floorplanNodes}>{layers.map(({id,title,icon:Icon})=><button key={id} type="button" aria-pressed={selected===id} onClick={()=>setSelected(id)}><Icon size={21}/><span>{t(title)}</span></button>)}</div>
   </div>
   <div className={s.floorplanDetail} aria-live="polite"><div><strong>{t(current.title)}</strong><p>{t(current.description)}</p></div><div className={s.floorplanConnections}>{related.map(([a,b])=><button type="button" key={a+":"+b} onClick={()=>setSelected(a===selected?b:a)}>{t(layers.find(l=>l.id===(a===selected?b:a))?.title??"")}<ArrowRight size={14}/></button>)}</div></div>
   <small className={s.floorplanNote}>{t("Temsili mimari önizleme. Gerçek kaynak kodu haritası yalnızca sistem sahibine açıktır.")}</small>
  </div>
 </section>;
}
