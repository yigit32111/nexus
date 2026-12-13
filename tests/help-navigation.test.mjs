import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("Help Center is reachable from both sidebar and account menu",()=>{
 const s=read("components/Sidebar.tsx");
 assert.equal((s.match(/href="\/help"/g)||[]).length,2);
 assert.match(s,/href="\/help" prefetch=\{false\} className="sidebar-workspace"/);
 assert.match(s,/href="\/help" prefetch=\{false\} onClick=/);
});
test("Help Center provides a prominent link to actual support actions",()=>{
 assert.match(read("app/help/HelpContent.tsx"),/href="#support-tickets"/);
 assert.match(read("components/SupportCenter.tsx"),/id="support-tickets"/);
});
