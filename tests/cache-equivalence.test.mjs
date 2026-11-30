import test from "node:test";
import assert from "node:assert/strict";
import {definitionIntent,equivalentPayload} from "../lib/core/cache-equivalence.ts";
import {PrivateResponseCache} from "../lib/core/private-response-cache.ts";
const payload=q=>JSON.stringify([{role:"system",content:"test"},{role:"user",content:q}]);
test("equivalent Turkish definitions share only a scoped concept key",()=>{
 assert.equal(definitionIntent("Fotosentez nedir?"),definitionIntent("Fotosentez ne anlama gelir?"));
 assert.equal(equivalentPayload(payload("Fotosentez nedir?"),"Fotosentez nedir?"),equivalentPayload(payload("Fotosentez ne demek?"),"Fotosentez ne demek?"));
 assert.notEqual(definitionIntent("Kar nedir?"),definitionIntent("Kâr nedir?"));
 assert.notEqual(definitionIntent("Fotosentez nedir?"),definitionIntent("Solunum nedir?"));
});
test("ambiguous, private, current and numerical requests never receive an equivalence key",()=>{
 for(const q of ["Benim hesabım nedir?","Bugün hava durumu nedir?","Güncel fiyat nedir?","Fotosentez nasıl olur?","GPT 6 nedir?","Fotosentez nedir?\nİkinci görev"])assert.equal(definitionIntent(q),null,q);
});
test("cache isolates account, model, system instructions and expires",()=>{
 const c=new PrivateResponseCache(1000,10);
 const k=c.key("user-a",JSON.stringify(["model-a",equivalentPayload(payload("Fotosentez nedir?"),"Fotosentez nedir?")]));
 c.put(k,"answer",100);
 assert.equal(c.get(k,200),"answer");
 assert.equal(c.get(c.key("user-b",JSON.stringify(["model-a",equivalentPayload(payload("Fotosentez nedir?"),"Fotosentez nedir?")])),200),undefined);
 assert.equal(c.get(k,1100),undefined);
 const history=JSON.stringify([{role:"user",content:"Fotosentez nedir?"},{role:"assistant",content:"yanıt"},{role:"user",content:"Fotosentez ne demek?"}]);
 assert.equal(equivalentPayload(history,"Fotosentez ne demek?"),history);
});
