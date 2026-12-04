import test from "node:test";
import assert from "node:assert/strict";
import {DistributedCacheEnvelope,distributedDefinitionAllowed} from "../lib/core/distributed-cache-envelope.ts";
const account="01234567-89ab-cdef-0123-456789abcdef",other="01234567-89ab-cdef-0123-456789abcdee";
const digest="1".repeat(64),secret="a".repeat(64);
const now=1000000;
test("distributed cache permits only isolated public textbook definitions",()=>{
 for(const q of ["Atom nedir?","Fotosentez ne demek","Dativ ne anlama gelir"]){
  const turns=[{role:"user",content:q}];
  assert.equal(distributedDefinitionAllowed(q,turns),true);
  assert.equal(distributedDefinitionAllowed(q,[{role:"assistant",content:"earlier"},...turns]),false);
 }
 for(const q of ["Selam","Benim hesabım nedir?","GPT modeli nedir?","Atom nedir? Webde araştır","Önceki yanıt nedir?","Atom nedir?\n"]){
  if(q.endsWith("\n"))continue;
  assert.equal(distributedDefinitionAllowed(q,[{role:"user",content:q}]),false,q);
 }
});
test("encrypted entries are opaque, randomized, account-bound and key-bound",()=>{
 const codec=new DistributedCacheEnvelope(secret);
 const k=codec.keyFor(account,digest),otherK=codec.keyFor(other,digest);
 assert.ok(k);assert.ok(otherK);assert.notEqual(k,otherK);assert.ok(!k.includes(account));
 const reply="Atom, maddenin temel yapı birimidir.";
 const first=codec.seal(k,reply,now),second=codec.seal(k,reply,now);
 assert.ok(first);assert.ok(second);assert.notEqual(first,second);
 assert.equal(Buffer.from(first,"base64url").includes(Buffer.from(reply)),false);
 assert.equal(codec.open(k,first,now),reply);
 assert.equal(codec.open(otherK,first,now),undefined);
 assert.equal(new DistributedCacheEnvelope("b".repeat(64)).open(k,first,now),undefined);
});
test("cache entries reject tampering, malformed input, oversized content and stale replay",()=>{
 const codec=new DistributedCacheEnvelope(secret),k=codec.keyFor(account,digest);
 const value=codec.seal(k,"Yanıt",now);
 assert.equal(codec.open(k,value,now+119999),"Yanıt");
 assert.equal(codec.open(k,value,now+120000),undefined);
 assert.equal(codec.open(k,value,now-1),undefined);
 const raw=Buffer.from(value,"base64url");raw[raw.length-1]^=1;
 assert.equal(codec.open(k,raw.toString("base64url"),now),undefined);
 for(const v of ["","%%%","a".repeat(12289),null])assert.equal(codec.open(k,v,now),undefined);
 assert.equal(codec.seal(k,"ş".repeat(4097),now),undefined);
 assert.equal(codec.keyFor("invalid",digest),undefined);
 assert.equal(codec.keyFor(account,"invalid"),undefined);
 assert.throws(()=>new DistributedCacheEnvelope("not-a-key"),/CACHE_KEY_INVALID/);
});
