import {videoAssetId} from "./video-assets.ts";
export const VIDEO_JOB_LABELS={submitting:"Hazırlanıyor",review_required:"İnceleme gerekiyor",processing:"İşleniyor",awaiting_review:"Güvenlik incelemesi bekleniyor",failed:"Başarısız",cancelled:"İptal edildi",expired:"Süresi doldu"} as const;
export type JobStatusView={requestId:string;state:keyof typeof VIDEO_JOB_LABELS;updatedAt:string};
export function parseVideoJobStatusView(raw:unknown,expectedId:string):JobStatusView|null{
 if(videoAssetId(expectedId)!==expectedId||!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const body=raw as Record<string,unknown>;
 if(!body.job||typeof body.job!=="object"||Array.isArray(body.job))return null;
 const job=body.job as Record<string,unknown>;
 if(job.requestId!==expectedId||typeof job.state!=="string"||!Object.hasOwn(VIDEO_JOB_LABELS,job.state)||typeof job.updatedAt!=="string"||job.updatedAt.length>40||!Number.isFinite(Date.parse(job.updatedAt)))return null;
 return {requestId:expectedId,state:job.state as JobStatusView["state"],updatedAt:new Date(job.updatedAt).toISOString()};
}
