import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {isAwayFromLatest} from "../lib/chat/scroll-position.ts";
test("jump control is visible only when the reader is above the latest messages",()=>{
 const s={scrollHeight:2000,clientHeight:600,scrollTop:1400};
 assert.equal(isAwayFromLatest(s),false);
 assert.equal(isAwayFromLatest({...s,scrollTop:1370}),false);
 assert.equal(isAwayFromLatest({...s,scrollTop:1367}),true);
 assert.equal(isAwayFromLatest({...s,scrollTop:1200}),true);
 assert.equal(isAwayFromLatest({...s,scrollTop:1401}),false);
 assert.equal(isAwayFromLatest({scrollHeight:400,clientHeight:600,scrollTop:0}),false);
 assert.equal(isAwayFromLatest({...s,clientHeight:0}),false);
});
test("conversation handles its own scroll, exposes a conditional accessible button and drops unconditional page scrolling",()=>{
 const list=readFileSync(new URL("../components/MessageList.tsx",import.meta.url),"utf8");
 const scroll=readFileSync(new URL("../lib/chat/use-conversation-scroll.ts",import.meta.url),"utf8");
 const page=readFileSync(new URL("../app/ChatWorkspace.tsx",import.meta.url),"utf8");
 assert.match(list,/chatId&&showJump&&<button/);
 assert.match(list,/aria-label=\{t\("En yeni mesaja dön"\)\}/);
 assert.match(list,/onClick=\{jumpToLatest\}/);
 assert.match(list,/onScroll=\{onConversationScroll\}/);
 assert.match(scroll,/if\(followsLatest.current\)el.scrollTop=el.scrollHeight/);
 assert.doesNotMatch(page,/endRef.current\?\.scrollIntoView/);
});
test("jump activation preserves focus and viewport changes restore the true bottom",()=>{
 const list=readFileSync(new URL("../components/MessageList.tsx",import.meta.url),"utf8");
 const scroll=readFileSync(new URL("../lib/chat/use-conversation-scroll.ts",import.meta.url),"utf8");
 assert.match(scroll,/el\.focus\(\{preventScroll:true\}\)/);
 assert.match(list,/tabIndex=\{-1\} role="region" aria-label=\{t\("Sohbet mesajları"\)\}/);
 assert.match(scroll,/else if\(!isAwayFromLatest\(el\)\)\{followsLatest.current=true;el.scrollTop=el.scrollHeight;setShowJump\(false\);\}/);
});
