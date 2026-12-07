import {videoAssetId} from "./video-assets.ts";
export type PublicVideoJobState="submitting"|"review_required"|"processing"|"awaiting_review"|"failed"|"cancelled"|"expired";
const states:Record<string,PublicVideoJobState>={submitting:"submitting",unknown:"review_required",active:"processing",completed:"awaiting_review",failed:"failed",cancelled:"cancelled",expired:"expired"};
/** A provider completion is never delivery authorization. Return only account-scoped status,
 * not provider IDs, prompt hashes, credit amounts or storage links. */
export function publicVideoJobStatus(owner:string,id:string,raw:unknown){
 if(videoAssetId(owner)!==owner||videoAssetId(id)!==id||!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const row=raw as Record<string,unknown>;
 if(row.user_id!==owner||row.request_id!==id||typeof row.state!=="string"||!Object.hasOwn(states,row.state)||typeof row.updated_at!=="string"||row.updated_at.length>40||!Number.isFinite(Date.parse(row.updated_at)))return null;
 return {requestId:id,state:states[row.state],updatedAt:new Date(row.updated_at).toISOString()};
}
