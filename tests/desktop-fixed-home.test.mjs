import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("desktop fixed home and rail styles are scoped to desktop and empty chats",()=>{
 const css=read("app/nexus-brand.css");
 assert.ok(css.includes("@media(min-width:821px){\n .nexus-app .brand-home{overflow:hidden"));
 assert.ok(css.includes("@media(min-width:1200px){\n .nexus-app .nexus-rail{overflow:hidden"));
 assert.ok(css.includes("max-height:480px"));
 assert.ok(css.includes(".brand-home:has(.attachment-tray,.notice-bar,.edit-indicator)"));
 const page=read("app/page.tsx");
 assert.ok(page.includes('brandHome&&!canvasDoc?" brand-home nexus-gold-atmosphere"'));
 assert.ok(page.includes('activeChat.messages.every(m=>m.id==="intro")'));
 assert.ok(read("app/globals.css").includes(".conversation-scroll{flex:1;min-height:0;overflow:auto"));
});
