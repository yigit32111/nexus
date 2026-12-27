import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("chat does not dispatch Work requests or paid image tools",()=>{
 const chat=read("lib/chat/workspace-send.ts");
 assert.match(read("lib/chat/workspace-composer.ts"),/area==="chat"&&!editingMessageId&&input\.trim\(\)&&planWork\(input,activeChat\?\.messages\)/);
 assert.match(chat,/semanticImageRouting=area==="work"&&/);
 assert.match(chat,/if\(area==="work"&&imagePrompt/);
 assert.match(read("lib/chat/chat-request.ts"),/webAccess: area==="work"&&prefs\.webAccess!==false/);
});
test("conversation and Work controls are mode-specific",()=>{
 const composer=read("components/Composer.tsx"),chat=read("app/ChatWorkspace.tsx"),messages=read("components/MessageRow.tsx");
 assert.match(composer,/area==="chat"&&<button\s+type="button"\s+onClick=\{onOpenLiveVoice\}/);
 assert.match(composer,/area==="work"&&<button\s+type="button"\s+onClick=\{\(\) => fileRef/);
 assert.match(chat,/area==="work"&&canvasDoc && \(/);
 assert.match(messages,/workTools=\{area==="work"\}/);
 assert.doesNotMatch(read("components/Sidebar.tsx"),/<WorkspaceToolMenu/);
});
test("mode transitions preserve attachments and return to Work conversation",()=>{
 const chat=read("lib/chat/use-workspace-chats.ts"),work=read("app/workspace/page.tsx");
 assert.match(chat,/if\(files\.length\)\{setNotice/);
 assert.match(chat,/busy\|\|abortRef\.current\|\|attachmentReadRef\.current/);
 assert.match(read("lib/chat/workspace-composer.ts"),/openWork\(intent\)/);
 assert.match(work,/<ChatWorkspace legacyWork/);
 assert.match(read("lib/chat/use-work-dock.ts"),/window.history.replaceState/);
 assert.doesNotMatch(read("lib/chat/workspace-composer.ts"),/router.push/);
});
