"use client";
import {useMemo,useState} from "react";
import type {FloorplanData,FloorplanGroup} from "../lib/floorplan/types";
import styles from "../app/admin/floorplan/floorplan.module.css";

const groups:{id:FloorplanGroup;title:string;description:string}[]=[
 {id:"screens",title:"Ekranlar",description:"Next.js sayfaları ve düzenleri"},
 {id:"components",title:"Arayüz",description:"Sohbet ve UI bileşenleri"},
 {id:"api",title:"API katmanı",description:"Sunucu uç noktaları"},
 {id:"engines",title:"NEXUS motorları",description:"Model, araştırma ve iş mantığı"},
 {id:"types",title:"Veri türleri",description:"Paylaşılan tip tanımları"},
 {id:"infra",title:"Altyapı",description:"İstemciler ve yardımcı kod"},
 {id:"billing",title:"Üyelik ve kullanım",description:"Kredi ve ödeme mantığı"},
 {id:"services",title:"Dış servisler",description:"Tanımlı servis referansları"}
];
const kinds={import:"Kod bağımlılığı",request:"API isteği",service:"Servis referansı"} as const;
const center=(i:number)=>({x:125+(i%4)*250,y:105+Math.floor(i/4)*210});
export function FloorplanExplorer({data}:{data:FloorplanData}){
 const [group,setGroup]=useState<FloorplanGroup>("api");
 const [query,setQuery]=useState("");
 const [selected,setSelected]=useState("");
 const [kind,setKind]=useState<"all"|"import"|"request"|"service">("all");
 const byId=useMemo(()=>new Map(data.nodes.map(n=>[n.id,n])),[data]);
 const graph=useMemo(()=>{
  const counts=new Map<FloorplanGroup,number>(), links=new Map<string,{from:FloorplanGroup;to:FloorplanGroup;count:number}>();
  for(const n of data.nodes)counts.set(n.group,(counts.get(n.group)??0)+1);
  for(const e of data.edges){
   if(kind!=="all"&&e.kind!==kind)continue;
   const a=byId.get(e.from)?.group,b=byId.get(e.to)?.group;
   if(!a||!b||a===b)continue;
   const key=a+":"+b,prev=links.get(key);
   links.set(key,{from:a,to:b,count:(prev?.count??0)+1});
  }
  return {counts,links:[...links.values()]};
 },[data,byId,kind]);
 const visible=useMemo(()=>data.nodes.filter(n=>n.group===group&&(!query||[n.id,n.route??"",n.label].some(s=>s.toLowerCase().includes(query.toLowerCase())))),[data,group,query]);
 const chosen=byId.get(selected);
 const current=groups.find(g=>g.id===group)!;
 const relevant=graph.links.filter(e=>e.from===group||e.to===group);
 const neighbors=chosen?data.edges.filter(e=>(kind==="all"||e.kind===kind)&&(e.from===chosen.id||e.to===chosen.id)):[];
 function pick(id:string){
  const node=byId.get(id);
  if(node){setGroup(node.group);setQuery("");setSelected(id);}
 }
 function selectGroup(id:FloorplanGroup){setGroup(id);setSelected("");setQuery("");}
 return <div className={styles.explorer}>
  <div className={styles.metrics}>
   <div><span>Kaynak dosyaları</span><strong>{data.nodes.filter(n=>n.group!=="services").length}</strong></div>
   <div><span>API uç noktaları</span><strong>{data.nodes.filter(n=>n.route).length}</strong></div>
   <div><span>Bağlantılar</span><strong>{data.edges.length}</strong></div>
   <div><span>Servis referansları</span><strong>{graph.counts.get("services")??0}</strong></div>
  </div>
  <section className={styles.panel}>
   <div className={styles.heading}><div><h2>Mimari katmanlar</h2><p>Bir katmanı seçerek bağlantılarını ve gerçek kaynak dosyalarını incele.</p></div><label>Bağlantı türü<select value={kind} onChange={e=>setKind(e.target.value as typeof kind)}><option value="all">Tümü</option><option value="import">Kod bağımlılıkları</option><option value="request">API istekleri</option><option value="service">Servis referansları</option></select></label></div>
   <div className={styles.map}>
    <svg className={styles.lines} viewBox="0 0 1000 420" preserveAspectRatio="none" aria-hidden="true">
     <defs><marker id="fp-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8 Z" fill="#ffd500"/></marker></defs>
     {relevant.map(e=>{const a=center(groups.findIndex(g=>g.id===e.from)),b=center(groups.findIndex(g=>g.id===e.to));return <line key={e.from+e.to} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#ffd500" strokeOpacity=".48" strokeWidth={Math.min(4,1+Math.log2(e.count+1)/2)} vectorEffect="non-scaling-stroke"/>;})}
    </svg>
    <div className={styles.groups}>{groups.map(g=><div className={styles.slot} key={g.id}><button type="button" aria-pressed={group===g.id} onClick={()=>selectGroup(g.id)}><span>{g.title}</span><strong>{graph.counts.get(g.id)??0}</strong><small>{g.description}</small></button></div>)}</div>
   </div>
   <div className={styles.connections}><h3>{current.title} · katman bağlantıları</h3>{relevant.length?relevant.map(e=><button type="button" key={e.from+":"+e.to} onClick={()=>selectGroup(e.from===group?e.to:e.from)}>{groups.find(g=>g.id===e.from)?.title} → {groups.find(g=>g.id===e.to)?.title}<b>{e.count}</b></button>):<p>Bu filtrede katmanlar arası bağlantı bulunmadı.</p>}</div>
  </section>
  <div className={styles.details}>
   <section className={styles.panel}><h2>{current.title} · dosyalar</h2><label className={styles.search}>Dosya veya endpoint ara<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Örn. chat"/></label><p className={styles.muted}>{visible.length} sonuç</p><div className={styles.fileList}>{visible.map(n=><button key={n.id} type="button" aria-pressed={selected===n.id} onClick={()=>pick(n.id)}><span>{n.id}</span>{n.route&&<small>{n.methods?.join(", ")||"Route"} {n.route}</small>}</button>)}{!visible.length&&<p>Sonuç bulunamadı.</p>}</div></section>
   <section className={styles.panel}><h2>Bağımlılık ayrıntıları</h2>{chosen?<><p className={styles.path}>{chosen.id}</p>{chosen.route&&<p>{chosen.methods?.join(", ")} {chosen.route}</p>}<p className={styles.muted}>{neighbors.length} doğrudan bağlantı</p><div className={styles.fileList}>{neighbors.map(e=><button type="button" key={e.from+e.to+e.kind} onClick={()=>pick(e.from===chosen.id?e.to:e.from)}><small>{e.from===chosen.id?"Giden →":"Gelen ←"} · {kinds[e.kind]}</small><span>{e.from===chosen.id?e.to:e.from}</span></button>)}</div></>:<p className={styles.muted}>Bir dosya seçerek gelen ve giden bağlantıları görüntüle.</p>}</section>
  </div>
  <p className={styles.note}>Derleme sırasında statik kaynak taraması yapılır. Harita çalışma zamanı trafiği, canlı servis durumu veya güvenlik denetimi değildir. Dinamik çağrılar, SQL ilişkileri ve çözümlenemeyen bağlantılar kapsam dışı olabilir. Gizli değerler ve kaynak kod içerikleri gösterilmez.</p>
 </div>;
}
