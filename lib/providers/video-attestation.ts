import {createHash,verify,type KeyObject} from "node:crypto";
import {videoRequestHash} from "./video-job-ledger.ts";
import {VIDEO_SAFETY_POLICY,type VideoModerator} from "./video-safety.ts";
import {validVideoBytes,videoAssetId} from "./video-assets.ts";
import type {VerifiedVideoQuote} from "./video-credit-policy.ts";
type Request=VerifiedVideoQuote["request"];
type Envelope={fields:unknown;signature:unknown};
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const money=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=1&&n<=5000000;
const timestamp=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0;
const freshness=(issued:unknown,expires:unknown,now:number):issued is number=>timestamp(issued)&&timestamp(expires)&&timestamp(now)&&issued<=now&&expires>now&&expires-issued<=60000;
const digest=(bytes:Uint8Array)=>createHash("sha256").update(bytes).digest("hex");
const envelope=(x:unknown):x is Envelope=>obj(x)&&Object.keys(x).length===2&&"fields" in x&&"signature" in x;
function verified(raw:unknown,key:KeyObject,expected:(f:Record<string,unknown>)=>unknown[]|null){
 if(!envelope(raw)||!obj(raw.fields)||typeof raw.signature!=="string"||! /^[A-Za-z0-9_-]{86}$/.test(raw.signature))return null;
 try{
  if(key.type!=="public"||key.asymmetricKeyType!=="ed25519")return null;
  const signature=Buffer.from(raw.signature,"base64url");
  if(signature.length!==64||signature.toString("base64url")!==raw.signature)return null;
  const fields=raw.fields,canonical=expected(fields);
  return canonical&&verify(null,Buffer.from(JSON.stringify(canonical)),key,signature)?fields:null;
 }catch{return null;}
}
/** A signature verifies an independently trusted issuer's assertion, not the truth of the claim.
 * Use only a contracted provider-side issuer with a binding cap; no issuer or provider is provisioned. */
export function verifyBoundVideoQuote(raw:unknown,key:KeyObject,owner:string,requestId:string,request:Readonly<Request>,provider:string,now=Date.now()):VerifiedVideoQuote|null{
 if(videoAssetId(owner)!==owner||videoAssetId(requestId)!==requestId||!provider||provider.length>100)return null;
 const hash=videoRequestHash(request);
 const f=verified(raw,key,v=>{
  if(v.version!=="nexus-video-price-v1"||v.provider!==provider||v.owner!==owner||v.requestId!==requestId||v.requestHash!==hash||v.bindingMaximum!==true||v.currency!=="USD"||!money(v.upperBoundMicrousd)||!freshness(v.issuedAt,v.expiresAt,now))return null;
  return [v.version,v.provider,v.owner,v.requestId,v.requestHash,v.bindingMaximum,v.currency,v.upperBoundMicrousd,v.issuedAt,v.expiresAt];
 });
 return f?{request:{...request},upperBoundMicrousd:f.upperBoundMicrousd as number,issuedAt:f.issuedAt as number,expiresAt:f.expiresAt as number}:null;
}
type Coverage="prompt"|"video_and_audio";
/** No partial frame sampling, missing audio or incomplete categories can produce an allow verdict. */
export function verifyVideoReview(raw:unknown,key:KeyObject,coverage:Coverage,hash:string,now=Date.now()){
 if(!/^[0-9a-f]{64}$/.test(hash)||!["prompt","video_and_audio"].includes(coverage))return null;
 const f=verified(raw,key,v=>{
  if(v.version!=="nexus-video-review-v1"||v.policy!==VIDEO_SAFETY_POLICY||v.coverage!==coverage||v.subjectHash!==hash||v.complete!==true||v.policyCoverage!=="all_required_categories"||!freshness(v.issuedAt,v.expiresAt,now)||!["allow","block"].includes(v.decision as string))return null;
  if(coverage==="prompt"?(v.visual!=="not_applicable"||v.audio!=="not_applicable"):(v.visual!=="all_decoded_frames"||(v.audio!=="all_audio_tracks"&&v.audio!=="verified_no_audio")))return null;
  return [v.version,v.policy,v.coverage,v.subjectHash,v.complete,v.policyCoverage,v.visual,v.audio,v.decision,v.issuedAt,v.expiresAt];
 });
 return f?{policy:VIDEO_SAFETY_POLICY,coverage,complete:true,decision:f.decision}:null;
}
/** Inject only a vetted, separately trusted review service. Never accept browser verdicts.
 * No credential, remote endpoint or default allow implementation is supplied. */
export function createAttestedVideoModerator(key:KeyObject,source:{prompt:(request:Readonly<Request>,signal:AbortSignal)=>Promise<unknown>;media:(bytes:Uint8Array,signal:AbortSignal)=>Promise<unknown>},now=Date.now):VideoModerator{
 return {
  async prompt(request,signal){
   if(signal.aborted)return null;
   try{
    const hash=videoRequestHash(request),raw=await source.prompt(request,signal);
    return signal.aborted?null:verifyVideoReview(raw,key,"prompt",hash,now());
   }catch{return null;}
  },
  async media(bytes,signal){
   if(signal.aborted||!validVideoBytes(bytes))return null;
   try{
    const hash=digest(bytes),raw=await source.media(Uint8Array.from(bytes),signal);
    return signal.aborted||digest(bytes)!==hash?null:verifyVideoReview(raw,key,"video_and_audio",hash,now());
   }catch{return null;}
  }
 };
}
