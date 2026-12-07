export const VIDEO_REVIEW_LABELS={
 stale_submission:"Gecikmiş gönderim",unknown_submission:"Belirsiz gönderim",expired_lease:"Süresi dolmuş takip",stopped_unsettled:"Durdurulmuş açık kredi kaydı",terminal_unsettled:"Sonuçlanmamış maliyet kaydı",archive_incomplete:"Eksik arşiv kaydı",ledger_mismatch:"Finansal kayıt uyuşmazlığı"
} as const;
export type VideoReviewSummary=Record<keyof typeof VIDEO_REVIEW_LABELS,number>;
export function parseVideoReviewSummary(raw:unknown):VideoReviewSummary|null{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const record=raw as Record<string,unknown>,keys=Object.keys(VIDEO_REVIEW_LABELS) as (keyof VideoReviewSummary)[];
 if(Object.keys(record).length!==keys.length)return null;
 const summary={} as VideoReviewSummary;
 for(const key of keys){
  const n=record[key];
  if(typeof n!=="number"||!Number.isSafeInteger(n)||n<0)return null;
  summary[key]=n;
 }
 return summary;
}
