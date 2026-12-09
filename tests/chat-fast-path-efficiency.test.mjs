import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=readFileSync(new URL("../app/api/chat/route.ts",import.meta.url),"utf8");
test("minimal greeting system never removes substantive system instructions or changes selected provider",()=>{
 assert.match(src,/compactCasual&&greeting\?buildGreetingSystem\(systemArgs\)/);
 assert.match(src,/let completionSystem = compactCasual\?system:system \+/);
 assert.match(src,/requested: automatic \? "auto" : model/);
 assert.match(src,/await reserveCompletion\(/);
 assert.match(src,/paidChoice\?settle\(reportedCost\(payload\?\.usage\)\)/);
});
test("retry cancellation is nonblocking and provider health excludes reservation time",()=>{
 assert.match(src,/if\(retry\)\{void response\.body\?\.cancel\(\)\.catch\(\(\)=>\{\}\);response=retry;rateLimit=undefined;rateLimitNoted=false;\}/);
 assert.match(src,/const observedLatency=Math.max\(0,Date.now\(\)-providerStarted\)/);
});
