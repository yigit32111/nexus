import test from "node:test";
import assert from "node:assert/strict";
import {videoReservation,videoSettlement} from "../lib/providers/video-credit-policy.ts";
const models=[{id:"fixture/video",name:"Fixture",durations:[4,8],ratios:["16:9"],resolutions:["720p","1080p"],audio:true,pricingSkus:{generate:"0.50"}}];
const req={model:"fixture/video",prompt:"A boat",duration:4,aspect_ratio:"16:9",resolution:"720p",generate_audio:false};
const now=100000,quote={request:req,upperBoundMicrousd:500000,issuedAt:now-1000,expiresAt:now+1000};
const limits={wallet:600000,daily:600000,global:600000,perRequest:600000};
test("requires verified fresh request-bound quote, never derives from SKU",()=>{
 assert.equal(videoReservation(req,models,null,limits,now),null);
 assert.equal(videoReservation(req,models,quote,limits,now).reservedMicrousd,500000);
 for(const changed of [{duration:8},{resolution:"1080p"},{generate_audio:true},{prompt:"Different"}])assert.equal(videoReservation({...req,...changed},models,quote,limits,now),null);
 for(const bad of [{expiresAt:now},{issuedAt:now+1},{issuedAt:now-61000},{upperBoundMicrousd:NaN},{upperBoundMicrousd:0},{upperBoundMicrousd:1.5}])assert.equal(videoReservation(req,models,{...quote,...bad},limits,now),null);
});
test("requires every budget limit to cover the full reservation",()=>{
 for(const k of Object.keys(limits))for(const amount of [499999,-1,NaN,Infinity,1.2])assert.equal(videoReservation(req,models,quote,{...limits,[k]:amount},now),null);
 assert.equal(videoReservation(req,models,quote,{...limits,wallet:500000},now).reservedMicrousd,500000);
});
test("unknown cost holds funds and verified zero cost is valid",()=>{
 for(const cost of [undefined,null,NaN,-1,0.5])assert.deepEqual(videoSettlement(500000,cost,true),{action:"retain"});
 assert.deepEqual(videoSettlement(500000,0,false),{action:"retain"});
 assert.deepEqual(videoSettlement(500000,0,true),{action:"settle",actualMicrousd:0});
 assert.deepEqual(videoSettlement(500000,300000,true),{action:"settle",actualMicrousd:300000});
});
test("cost overrun is reviewed without automatic debit or release",()=>{
 assert.deepEqual(videoSettlement(500000,500001,true),{action:"review_overrun",actualMicrousd:500001});
});
