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
