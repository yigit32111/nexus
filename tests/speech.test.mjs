import test from "node:test";
import assert from "node:assert/strict";
import {speechError, speechLanguage, speechText, spokenReply, speechCanAutoFinish} from "../lib/core/speech.ts";
import {resolveChatPreferences} from "../lib/core/chat-system-prompt.ts";

test("speech snapshots preserve all phrases and tolerate missing alternatives",()=>{
  assert.equal(speechText([{0:{transcript:" merhaba "}}, {}, {0:{transcript:"NEXUS"}}]),"merhaba NEXUS");
});
test("permission and service failures get distinct recovery messages",()=>{
  assert.equal(speechError("NotAllowedError"),speechError("not-allowed"));
  assert.notEqual(speechError("network"),speechError("audio-capture"));
});

test("only finalized speech is sent while live captions include interim speech",()=>{
  const snapshot=[{isFinal:true,0:{transcript:" Merhaba "}},{isFinal:false,0:{transcript:"kararsız"}}, {0:{transcript:"geçici"}}];
  assert.equal(speechText(snapshot),"Merhaba kararsız geçici");
  assert.equal(speechText(snapshot,true),"Merhaba");
  assert.equal(speechText(snapshot.slice(1),true),"");
});

test("voice prompts use a supported language and read link labels without markup",()=>{
  assert.equal(speechLanguage("de-DE"),"de-DE");
  assert.equal(speechLanguage("__proto__"),undefined);
  assert.match(resolveChatPreferences({liveVoice:true,voiceLanguage:"en-US"}).liveVoiceRule,/İngilizce/);
  assert.doesNotMatch(resolveChatPreferences({liveVoice:true,voiceLanguage:"arbitrary input"}).liveVoiceRule,/arbitrary input/);
  assert.equal(resolveChatPreferences({voiceLanguage:"en-US"}).liveVoiceRule,"");
  assert.equal(spokenReply("## Hello\n**Read** [the guide](https://example.com/guide).\n\x60\x60\x60js\nconsole.log('example');\n\x60\x60\x60\nUse \x60C#\x60."),"Hello Read the guide. Use C#.");
});

test("automatic speech endpoint requires a finalized nonempty transcript and no interim suffix",()=>{
 const final={isFinal:true,0:{transcript:"Merhaba"}},interim={isFinal:false,0:{transcript:"devam"}};
 assert.equal(speechCanAutoFinish([]),false);
 assert.equal(speechCanAutoFinish([interim]),false);
 assert.equal(speechCanAutoFinish([final,interim]),false);
 assert.equal(speechCanAutoFinish([final,{isFinal:false,0:{transcript:" "}}]),true);
 assert.equal(speechCanAutoFinish([final]),true);
});
