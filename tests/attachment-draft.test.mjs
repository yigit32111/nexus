import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canRestoreAttachmentDraft,needsAttachmentReupload} from "../lib/chat/attachment-draft.ts";
test("restoration is bound to the verified account, original chat and navigation epoch",()=>{
 const t={account:"a",chat:"one",epoch:1};
 assert.equal(canRestoreAttachmentDraft(t,t,"a",false),true);
 for(const current of [{...t,account:"b"},{...t,chat:"two"},{...t,epoch:2}])assert.equal(canRestoreAttachmentDraft(t,current,"a",false),false);
 assert.equal(canRestoreAttachmentDraft(t,t,"b",false),false);
 assert.equal(canRestoreAttachmentDraft(t,t,"a",true),false);
});
test("historical attachment metadata cannot silently become a text-only regeneration",()=>{
 const user={role:"user",attachments:[{name:"photo.jpg"}]};
 assert.equal(needsAttachmentReupload([user],undefined,0),true);
 assert.equal(needsAttachmentReupload(undefined,user,0),true);
 assert.equal(needsAttachmentReupload([user],undefined,1),false);
 assert.equal(needsAttachmentReupload([{role:"user"}],undefined,0),false);
});
test("attached images take the chat path and unsuccessful requests restore only the current draft",()=>{
 const page=readFileSync(new URL("../lib/chat/workspace-send.ts",import.meta.url),"utf8");
 assert.match(page,/if\(area==="work"&&imagePrompt&&!files.length&&text===undefined/);
 assert.match(readFileSync(new URL("../lib/chat/chat-request.ts",import.meta.url),"utf8"),/attachments: selectedFiles/);
 assert.match(readFileSync(new URL("../lib/chat/workspace-errors.ts",import.meta.url),"utf8"),/if\(!state.content.trim\(\)\)restoreAttachments\(\)/);
 assert.match(page,/setFiles\(current=>current.length\?current:selectedFiles\)/);
});
