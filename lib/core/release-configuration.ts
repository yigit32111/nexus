/** Configuration is not proof of operational readiness. Return only allowlisted states. */
type Flags=Readonly<Record<string,string|undefined>>;
type State="disabled"|"limited"|"enabled"|"incomplete";
type Row={id:string;label:string;state:State};
export function releaseConfiguration(env:Flags):Row[]{
 const on=(key:string)=>env[key]==="true";
 const present=(key:string)=>Boolean(env[key]?.trim());
 const state=(flag:string,required:string[]=[],scope?:string):State=>!on(flag)?"disabled":required.some(k=>!present(k))?"incomplete":scope&&!on(scope)?"limited":"enabled";
 const cache=(flag:string,limited:boolean):State=>{
  if(!on(flag))return "disabled";
  if(present("NEXUS_RENDER_CACHE_REDIS_URL"))return /^redis:\/\/red-[a-z0-9]{10,40}:6379\/?$/.test(env.NEXUS_RENDER_CACHE_REDIS_URL!)&&/^[a-f0-9]{64}$/i.test(env.NEXUS_RENDER_CACHE_ENCRYPTION_KEY||"")?(limited?"limited":"enabled"):"incomplete";
  return present("NEXUS_CACHE_REDIS_REST_URL")&&present("NEXUS_CACHE_REDIS_REST_TOKEN")&&/^[a-f0-9]{64}$/i.test(env.NEXUS_CACHE_ENCRYPTION_KEY||"")?"enabled":"incomplete";
 };
 const knowledge=state("NEXUS_DURABLE_KNOWLEDGE_ENABLED",["NEXUS_EMBEDDING_KEY"],"NEXUS_DURABLE_KNOWLEDGE_ALL_USERS");
 return [
  {id:"memory",label:"Kalıcı hafıza",state:state("NEXUS_DURABLE_MEMORY_ENABLED",[],"NEXUS_DURABLE_MEMORY_ALL_USERS")},
  {id:"canvas",label:"Bulut Canvas",state:state("NEXUS_CANVAS_CLOUD_ENABLED",[],"NEXUS_CANVAS_CLOUD_ALL_USERS")},
  {id:"knowledge",label:"Kalıcı Knowledge Engine",state:knowledge!=="disabled"&&!on("NEXUS_SEMANTIC_EMBEDDINGS")?"incomplete":knowledge},
  {id:"image",label:"Özel görsel erişimi",state:state("NEXUS_IMAGE_STORAGE_ENABLED",[],"NEXUS_IMAGE_STORAGE_ALL_USERS_READ_ENABLED")},
  {id:"response",label:"Dağıtık yanıt önbelleği",state:cache("NEXUS_DISTRIBUTED_CACHE_ENABLED",true)},
  {id:"research",label:"Dağıtık araştırma önbelleği",state:cache("NEXUS_DISTRIBUTED_RESEARCH_CACHE_ENABLED",true)},
  {id:"health",label:"Dağıtık model sağlığı",state:cache("NEXUS_DISTRIBUTED_HEALTH_ENABLED",false)},
  {id:"rate",label:"Dağıtık istek limiti",state:state("NEXUS_DISTRIBUTED_RATE_ENABLED",["UPSTASH_REDIS_REST_URL","UPSTASH_REDIS_REST_TOKEN"])},
 ];
}
export const RELEASE_ACCEPTANCE=[
 "İki ayrı test hesabıyla hafıza ve Canvas: kayıt, yeniden açma, eski sürüm reddi, izolasyon ve temizlik.",
 "Knowledge: açık izin, sentetik belge, gerçek ücretsiz embedding, kaynak değişikliği ve silme.",
 "Görsel: yetkili üretim, özel erişim, yeniden yükleme, izolasyon ve silme.",
 "Gerçek Türkçe/kod benchmark, kaynak doğruluğu, kota ve maliyet mutabakatı.",
 "Gerçek sohbet cache isabeti, mobil cihaz ve ses testi, geri alma planı.",
] as const;
