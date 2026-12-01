import {modelPriority, FREE_MODELS} from "./plans.ts";
export type CatalogModel = {id:string; context:number; vision:boolean; prompt:number; completion:number; request:number; image:number; supported:string[]; cachedInputCeiling?:number; created?:number; description?:string};
export function isFreeModel(m: CatalogModel) {
  return m.prompt === 0 && m.completion === 0 && m.request === 0 && m.image === 0;
}

export function chooseModel(models:CatalogModel[],requested:string,defaultId:string,query:string,images:number,inputTokens:number,healthScore:(id:string)=>number=()=>0,purpose:"answer"|"planner"="answer") {
  const eligible=models.filter(m=>m.context>=inputTokens+(purpose==="planner"?640:4096)&&(!images||m.vision));
  if(requested!=="auto"){
    const exact=eligible.find(m=>m.id===(requested||defaultId));
    if(exact) return exact;
    if(requested) return undefined;
  }
  const free=eligible.filter(isFreeModel);
  const initialPriority=modelPriority(query,images);
  const normalized=query.toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"");
  const code=/\b(?:kod\w*|code|python|typescript|javascript|programla\w*|debug|yazilim\w*|algoritma\w*)\b/u.test(normalized);
  const reason=/\b(?:matematik\w*|ispat\w*|denklem\w*|analiz\w*|reasoning|math|karsilastir\w*|mantik\w*|hesapla\w*)\b/u.test(normalized);
  const complex=reason||code||query.length>800||inputTokens>12000;
  const long=inputTokens>12000||query.length>1200;
  const preferred=images?initialPriority:code?[FREE_MODELS.code,FREE_MODELS.recentCode,FREE_MODELS.reasoning,...initialPriority]:reason?[FREE_MODELS.reasoning,FREE_MODELS.chat,...initialPriority]:initialPriority;
  const score=(m:CatalogModel)=>{
    const meta=(m.id+" "+(m.description||"")).toLowerCase();
    const rank=preferred.indexOf(m.id);
    const priority=rank<0?0:Math.max(0,(images||complex?3:2)-rank*.45);
    const measured=healthScore(m.id);
    // Health penalties are bounded; uncertain catalog metadata cannot swamp task and observed health.
    const performance=Number.isFinite(measured)?Math.max(-5,Math.min(0,measured))*(complex?1:1.5):0;
    const recency=Math.max(0,1-Math.max(0,Date.now()/1000-(m.created||0))/(180*86400));
    const formatBonus=purpose==="planner"? (m.supported.includes("response_format")?4:0)+(m.supported.includes("temperature")?0.5:0):0;
    return priority+performance+recency+formatBonus+(code&&/coder|coding|code|programming/.test(meta)?3:0)
      +(complex&&/reason|think|math|analysis/.test(meta)?2.5:0)
      +(!complex&&/mini|flash|lite|small|fast|haiku/.test(meta)?2:0)
      +(long?Math.min(m.context/Math.max(inputTokens*4,1),4):0)
      +(m.id===defaultId?.trim()?0.15:0)+Math.min(m.context,128000)/128000;
  };
  return free.sort((a,b)=>score(b)-score(a)||a.id.localeCompare(b.id))[0];
}
export function estimateReservation(m:CatalogModel,inputTokens:number,images:number,web:boolean,outputTokens=4096){
  const total=(m.cachedInputCeiling ?? m.prompt)*inputTokens+m.completion*outputTokens+m.request+m.image*images+(web?0.05:0);
  return Math.ceil(total*1.25*1e6);
}

export function affordableOutput(m: CatalogModel, inputTokens: number, desired: number, budget: number) {
  const inputCost = (m.cachedInputCeiling ?? m.prompt) * inputTokens + m.request;
  return Math.min(desired, Math.max(0, Math.floor((budget / 1.25e6 - inputCost) / m.completion)));
}
export function parsePrice(v:unknown):number|null{
  if((typeof v!=="number"&&typeof v!=="string")||String(v).trim()==="")return null;
  const n=Number(v);return Number.isFinite(n)&&n>=0?n:null;
}
