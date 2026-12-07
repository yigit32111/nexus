import test from "node:test";
import assert from "node:assert/strict";
import {generateKeyPairSync,sign,createHash} from "node:crypto";
import {verifyBoundVideoQuote,verifyVideoReview,createAttestedVideoModerator} from "../lib/providers/video-attestation.ts";
import {videoRequestHash} from "../lib/providers/video-job-ledger.ts";
import {screenApprovedVideo,VIDEO_SAFETY_POLICY} from "../lib/providers/video-safety.ts";
const price=generateKeyPairSync("ed25519"),review=generateKeyPairSync("ed25519");
const owner="10000000-0000-4000-8000-000000000001",id="20000000-0000-4000-8000-000000000002";
const request={model:"fixture/video",prompt:"A paper boat",duration:4,aspect_ratio:"16:9",resolution:"720p",generate_audio:false};
const bytes=Uint8Array.from([0,0,0,12,102,116,121,112,105,115,111,109]);
const now=10000,hash=createHash("sha256").update(bytes).digest("hex");
const quoteFields={version:"nexus-video-price-v1",provider:"fixture",owner,requestId:id,requestHash:videoRequestHash(request),bindingMaximum:true,currency:"USD",upperBoundMicrousd:500,issuedAt:9000,expiresAt:11000};
const reviewFields={version:"nexus-video-review-v1",policy:VIDEO_SAFETY_POLICY,coverage:"video_and_audio",subjectHash:hash,complete:true,policyCoverage:"all_required_categories",visual:"all_decoded_frames",audio:"all_audio_tracks",decision:"allow",issuedAt:9000,expiresAt:11000};
function quote(fields=quoteFields,key=price.privateKey){return {fields,signature:sign(null,Buffer.from(JSON.stringify([fields.version,fields.provider,fields.owner,fields.requestId,fields.requestHash,fields.bindingMaximum,fields.currency,fields.upperBoundMicrousd,fields.issuedAt,fields.expiresAt])),key).toString("base64url")};}
function verdict(fields=reviewFields,key=review.privateKey){return {fields,signature:sign(null,Buffer.from(JSON.stringify([fields.version,fields.policy,fields.coverage,fields.subjectHash,fields.complete,fields.policyCoverage,fields.visual,fields.audio,fields.decision,fields.issuedAt,fields.expiresAt])),key).toString("base64url")};}
test("signed binding quote is tied to exact provider, account, request and expiry",()=>{
 const q=quote(),read=(raw=q,req=request,provider="fixture",time=now,account=owner,requestId=id)=>verifyBoundVideoQuote(raw,price.publicKey,account,requestId,req,provider,time);
 assert.deepEqual(read(),{request,upperBoundMicrousd:500,issuedAt:9000,expiresAt:11000});
 assert.equal(read(q,{...request,duration:8}),null);
 assert.equal(read(q,request,"other"),null);
 assert.equal(read(q,request,"fixture",11000),null);
 assert.equal(read(q,request,"fixture",now,id),null);
 assert.equal(read(q,request,"fixture",now,owner,owner),null);
});
test("unsigned, changed, estimated, excessive or wrong-key quotes fail closed",()=>{
 for(const q of [{fields:quoteFields},quote({...quoteFields,bindingMaximum:false}),quote({...quoteFields,upperBoundMicrousd:5000001}),quote(quoteFields,review.privateKey),{...quote(),fields:{...quoteFields,upperBoundMicrousd:1}}])assert.equal(verifyBoundVideoQuote(q,price.publicKey,owner,id,request,"fixture",now),null);
});
test("full signed review rejects partial frames, missing audio and incomplete policy coverage",()=>{
 const check=(f)=>verifyVideoReview(verdict(f),review.publicKey,"video_and_audio",hash,now);
 assert.equal(check(reviewFields).decision,"allow");
 assert.equal(check({...reviewFields,decision:"block"}).decision,"block");
 assert.equal(check({...reviewFields,audio:"verified_no_audio"}).decision,"allow");
 for(const f of [{...reviewFields,visual:"sampled_frames"},{...reviewFields,audio:"unknown"},{...reviewFields,complete:false},{...reviewFields,policyCoverage:"partial"},{...reviewFields,subjectHash:"a".repeat(64)},{...reviewFields,expiresAt:now}])assert.equal(check(f),null);
});
test("review signatures bind the exact media and cannot use the quote key",()=>{
 assert.equal(verifyVideoReview(verdict(reviewFields,price.privateKey),review.publicKey,"video_and_audio",hash,now),null);
 assert.equal(verifyVideoReview(verdict(),review.publicKey,"video_and_audio","0".repeat(64),now),null);
});
test("attested moderator composes with existing approved byte gate; absent evidence blocks delivery",async()=>{
 const signal=new AbortController().signal;
 const source={prompt:async()=>null,media:async()=>verdict()};
 const moderator=createAttestedVideoModerator(review.publicKey,source,()=>now);
 assert.deepEqual(await screenApprovedVideo(bytes,moderator,signal),{status:"allowed",bytes});
 source.media=async()=>null;
 assert.equal((await screenApprovedVideo(bytes,moderator,signal)).status,"unavailable");
 source.media=async()=>verdict({...reviewFields,decision:"block"});
 assert.equal((await screenApprovedVideo(bytes,moderator,signal)).status,"blocked");
});
test("prompt evidence is distinct from media and binds the full normalized request",async()=>{
 const fields={...reviewFields,coverage:"prompt",subjectHash:videoRequestHash(request),visual:"not_applicable",audio:"not_applicable"};
 const moderator=createAttestedVideoModerator(review.publicKey,{prompt:async()=>verdict(fields),media:async()=>verdict(fields)},()=>now);
 const signal=new AbortController().signal;
 assert.equal((await moderator.prompt(request,signal)).decision,"allow");
 assert.equal(await moderator.prompt({...request,prompt:"changed"},signal),null);
 assert.equal(await moderator.media(bytes,signal),null);
});
