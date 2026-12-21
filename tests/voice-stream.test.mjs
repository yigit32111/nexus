import test from "node:test";
import assert from "node:assert/strict";
import {voiceReply} from "../lib/core/speech.ts";
import {voiceSegments,createVoiceSpeechQueue,voicePlaybackTimeout} from "../lib/core/voice-stream.ts";

test("progressive voice only commits complete plain sentences and flushes remainder once",()=>{
 const first="Merhaba, bugün sana yardımcı olabilirim. ";
 const whole=first+"Bir sonraki cümle henüz";
 const a=voiceSegments(whole,0);
 assert.deepEqual(a.segments,[first.trim()]);
 const b=voiceSegments(whole,a.offset);
 assert.deepEqual(b.segments,[]);
 assert.deepEqual(voiceSegments(whole,a.offset,true),{offset:whole.length,segments:["Bir sonraki cümle henüz"]});
});
test("Markdown, links, abbreviations and decimals do not become speculative fragments",()=>{
 for(const text of ["Bu konuda **önemli bir bilgi. Sonra","Bir bağlantı https://example.invalid. Sonra","Bir örnek için Dr. Sonra","Örnek sayı 123.45 ile devam"]){
  assert.deepEqual(voiceSegments(text,0).segments,[],text);
 }
 assert.deepEqual(voiceSegments("**Merhaba.**",0,true).segments,["Merhaba."]);
});
function fixture(){
 const utterances=[],events=[];
 const queue=createVoiceSpeechQueue({speak:(text,end,error)=>{utterances.push({text,end,error});return true;},onStart:()=>events.push("start"),onDrained:()=>events.push("drained"),onError:()=>events.push("error")});
 return {queue,utterances,events};
}
test("voice starts before final response and drains only after both generation and playback",()=>{
 const {queue,utterances,events}=fixture();
 const a="Merhaba, bugün sana yardımcı olabilirim. ";
 const b=a+"İkinci cümle de artık tamamlandı. ";
 queue.push(a);assert.equal(utterances.length,1);
 queue.push(b);assert.equal(utterances.length,1);
 utterances[0].end();assert.equal(utterances.length,2);
 utterances[1].end();assert.deepEqual(events,["start"]);
 queue.finish(b+"Son bölüm.");assert.equal(utterances.length,3);
 utterances[2].end();assert.deepEqual(events,["start","drained"]);
 utterances[2].end();assert.deepEqual(events,["start","drained"]);
});
test("cancel ignores late speech callbacks, no drain or replay",()=>{
 const {queue,utterances,events}=fixture();
 queue.push("Merhaba, bugün sana yardımcı olabilirim. ");
 queue.cancel();utterances[0].end();utterances[0].error();queue.finish("Başka yanıt.");
 assert.deepEqual(events,["start"]);assert.equal(utterances.length,1);
});
test("audio failure stops the queue without resuming microphone",()=>{
 const {queue,utterances,events}=fixture();
 queue.finish("Merhaba.");
 utterances[0].error();utterances[0].end();
 assert.deepEqual(events,["start","error"]);
});

test("waiting between segments is distinct from audio playback and final drain",()=>{
 const events=[],ends=[];
 const queue=createVoiceSpeechQueue({speak:(_text,end)=>{ends.push(end);return true;},onStart:()=>{},onPlaying:()=>events.push("playing"),onWaiting:()=>events.push("waiting"),onDrained:()=>events.push("drained"),onError:()=>events.push("error")});
 const first="Merhaba, bugün sana yardımcı olabilirim. ";
 queue.push(first);ends[0]();
 assert.deepEqual(events,["playing","waiting"]);
 queue.finish(first+"Son bölüm.");ends[1]();
 assert.deepEqual(events,["playing","waiting","playing","drained"]);
});
test("speech watchdog uses bounded duration and handles invalid rates",()=>{
 assert.equal(voicePlaybackTimeout("Hi",1),15000);
 assert.ok(voicePlaybackTimeout("x".repeat(200),.7)>voicePlaybackTimeout("x".repeat(200),1.4));
 assert.equal(voicePlaybackTimeout("x".repeat(5000),.7),180000);
 assert.equal(voicePlaybackTimeout("x".repeat(200),NaN),voicePlaybackTimeout("x".repeat(200),1));
});

test("reasoning stays out of progressive speech, final playback and the caption fallback", () => {
  const open = "<think>Bu yalnızca gizli bir ara adımdır. Henüz bitmedi.";
  assert.deepEqual(voiceReply(open), {spoken:"", caption:""});
  assert.deepEqual(voiceSegments(open, 0).segments, []);
  const answer = open + "</think>İstanbul AI atölyesi<think>özel";
  assert.deepEqual(voiceSegments(answer, 0, true).segments, ["İstanbul AI atölyesi"]);
  assert.deepEqual(voiceReply(answer), {spoken:"İstanbul AI atölyesi", caption:"İstanbul AI atölyesi"});
  const code = "\x60\x60\x60js\nprint(42)\n\x60\x60\x60";
  assert.deepEqual(voiceReply("<think>hidden</think>" + code), {spoken:"", caption:code});
});
