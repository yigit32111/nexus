import test from "node:test";
import assert from "node:assert/strict";
import {localVoicesForLanguage,chooseLocalVoice,voicePause} from "../lib/core/voice-preferences.ts";
const voice=(voiceURI,lang,localService=true)=>({voiceURI,lang,localService,name:voiceURI});
const voices=[voice("remote","tr-TR",false),voice("wrong","en-US"),voice("regional","tr-CY"),voice("exact","tr-TR"),voice("exact","tr-TR"),voice("","tr-TR")];
test("device voice picker is language-scoped, local and deduplicated",()=>{
 assert.deepEqual(localVoicesForLanguage(voices,"tr-TR").map(v=>v.voiceURI),["regional","exact"]);
 assert.deepEqual(localVoicesForLanguage(voices,"de-DE"),[]);
});
test("voice selection respects a valid choice and falls back to exact locale, not wrong or remote voice",()=>{
 assert.equal(chooseLocalVoice(voices,"tr-TR","regional").voiceURI,"regional");
 for(const invalid of ["remote","wrong","missing",""])assert.equal(chooseLocalVoice(voices,"tr-TR",invalid).voiceURI,"exact");
 assert.equal(chooseLocalVoice(voices,"de-DE"),undefined);
});
test("turn pause accepts only supported settings",()=>{
 for(const valid of [1000,1600,2200])assert.equal(voicePause(valid),valid);
 for(const invalid of ["1600",null,NaN,0,999999])assert.equal(voicePause(invalid),1000);
});
