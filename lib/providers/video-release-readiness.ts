/** Read-only development readiness. Configuration alone never enables generation. */
export const VIDEO_REQUIRED_GATES=[
 {id:"storage",label:"Özel depolama"},
 {id:"ledger",label:"Video ve kredi kayıtları"},
 {id:"quote",label:"Doğrulanmış üst maliyet sınırı"},
 {id:"moderation",label:"Tam görüntü ve ses denetimi"},
 {id:"scheduler",label:"İş takip zamanlayıcısı"},
 {id:"reconciliation",label:"Belirsiz işlem kurtarma"},
 {id:"acceptance",label:"Gerçek üretim kabul testi"}
] as const;
export function videoReleaseReadiness(checks:{storage:boolean;ledger:boolean}){
 return {generationEnabled:false as const,gates:VIDEO_REQUIRED_GATES.map(g=>({...g,state:g.id==="storage"?(checks.storage?"verified":"unverified"):g.id==="ledger"?(checks.ledger?"verified":"unverified"):"blocked"}))};
}

type GateState="verified"|"unverified"|"blocked";
export type VideoGateRow={id:typeof VIDEO_REQUIRED_GATES[number]["id"];label:string;state:GateState};
export function parseVideoReadiness(raw:unknown):VideoGateRow[]|null{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const body=raw as Record<string,unknown>;
 if(body.generationEnabled!==false||!Array.isArray(body.gates)||body.gates.length!==VIDEO_REQUIRED_GATES.length)return null;
 const result:VideoGateRow[]=[];
 for(const expected of VIDEO_REQUIRED_GATES){
  const rows=body.gates.filter((r:unknown)=>!!r&&typeof r==="object"&&(r as Record<string,unknown>).id===expected.id);
  if(rows.length!==1)return null;
  const state=rows[0].state;
  if(expected.id==="storage"||expected.id==="ledger"){
   if(state!=="verified"&&state!=="unverified")return null;
  }else if(state!=="blocked")return null;
  result.push({...expected,state});
 }
 return result;
}
