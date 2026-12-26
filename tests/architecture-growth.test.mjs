import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

// Ratchet, not a universal file-size rule. Lower the ceiling when extracting
// a responsibility; deliberate increases require review and justification.
// Preserve readability rather than compressing multiple statements per line.
const limits={
  "app/ChatWorkspace.tsx":810,
  "app/api/chat/route.ts":55,
  "components/MessageList.tsx":140,
  "components/MessageRow.tsx":330,
  "components/SettingsModal.tsx":304,
};
for(const [path,max] of Object.entries(limits)){
  test("architecture growth guard: "+path,()=>{
    const source=readFileSync(new URL("../"+path,import.meta.url),"utf8");
    const lines=source.replace(/\r\n/g,"\n").replace(/\n$/,"").split("\n").length;
    assert.ok(lines<=max,`${path}: ${lines} lines exceeds reviewed ceiling ${max}; extract a cohesive responsibility or document a justified architecture change.`);
  });
}
