import test from "node:test";
import assert from "node:assert/strict";
import {PrivateResponseCache} from "../lib/core/private-response-cache.ts";

test("expired entries are purged before live entries are evicted, even after LRU promotion",()=>{
 const cache=new PrivateResponseCache(10,2,100);
 cache.put("a","first",0);
 cache.put("b","second",5);
 assert.equal(cache.get("a",8),"first");
 cache.put("c","third",10);
 assert.equal(cache.get("a",10),undefined);
 assert.equal(cache.get("b",10),"second");
 assert.equal(cache.get("c",10),"third");
});
test("replacement and nonmonotonic injected timestamps preserve absolute expiry",()=>{
 const cache=new PrivateResponseCache(10,4,100);
 cache.put("a","old",10);
 cache.put("a","new",12);
 cache.put("b","earlier",0);
 cache.put("c","third",11);
 assert.equal(cache.get("b",11),undefined);
 assert.equal(cache.get("a",20),"new");
 assert.equal(cache.get("c",20),"third");
 assert.equal(cache.get("a",22),undefined);
 assert.equal(cache.get("c",21),undefined);
});
test("byte-budget eviction and account-scoped keys remain unchanged",()=>{
 const cache=new PrivateResponseCache(100,4,8);
 cache.put("a","abc",0);
 cache.put("b","def",1);
 assert.equal(cache.get("a",2),"abc");
 cache.put("c","xyz",3);
 assert.equal(cache.get("b",3),undefined);
 assert.equal(cache.get("a",3),"abc");
 assert.equal(cache.get("c",3),"xyz");
 assert.notEqual(cache.key("account-a","query"),cache.key("account-b","query"));
});
