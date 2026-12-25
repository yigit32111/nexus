import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {privateOwnerJoke} from "../lib/core/private-owner-joke.ts";
const conf=JSON.stringify({questions:["Kurgusal örnek nedir?"],answer:"Bir masal yanıtı."});
test("matches exact normalized configured question and labels fiction",()=>{
 assert.equal(privateOwnerJoke("KURGUSAL ÖRNEK NEDİR!",conf),"Kurgu/şaka — gerçek kişisel bilgi değildir. Bir masal yanıtı.");
 assert.equal(privateOwnerJoke("Kurgusal örnek nedir? başka bilgi",conf),null);
});
test("missing, invalid or excessive config fails closed",()=>{
 for(const value of [undefined,"bad",JSON.stringify({questions:[],answer:"örnek"}),JSON.stringify({questions:["Kurgusal örnek nedir?"],answer:"<script>"})])assert.equal(privateOwnerJoke("Kurgusal örnek nedir?",value),null);
});
test("route gates the configured response on verified primary owner and a fresh private chat",()=>{
 const source=readFileSync(new URL("../lib/chat/server/planning.ts",import.meta.url),"utf8");
 assert.match(source,/const privateJoke=isCoreOwnerId\(user\.id\)/);
 assert.match(source,/messages\.length===1[\s\S]*?privateOwnerJoke\(latestUserQuery,process\.env\.NEXUS_PRIVATE_OWNER_JOKE_JSON\):null;/);
});
