import {chatPipelineSource} from "./chat-pipeline-source.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("explicit chat image intent dispatches directly to the existing image endpoint",()=>{
 const page=read("lib/chat/workspace-send.ts"),composer=read("components/Composer.tsx"),menu=read("components/WorkspaceToolMenu.tsx");
 assert.doesNotMatch(composer,/onGenerateImage|onToggleWebSearch|<ChatResearch/);
 assert.match(page,/const imagePrompt=imageCreationPrompt\(rawContent\)/);
 assert.match(page,/await generateChatImage\(imagePrompt,rawContent\)/);
 assert.match(page,/!opts\?\.regenerateFrom&&!opts\?\.continuationModel/);
 assert.match(composer,/imageCreationPrompt\(input\)/);
 assert.match(read("lib/chat/workspace-image.ts"),/fetch\("\/api\/image\/generate"/);
 assert.match(read("lib/chat/workspace-image.ts"),/JSON\.stringify\(\{prompt,size:chatImageSize\(prompt\)\}\)/);
 assert.match(menu,/imageEnabled&&onGenerateImage&&<button type="button" onClick=\{onGenerateImage\}/);
 assert.doesNotMatch(menu,/href=/);
});
test("chat preview stays in the session and requires the authorized account and explicit action",()=>{
 const page=read("lib/chat/workspace-image.ts"),route=read("app/api/image/generate/route.ts");
 const fn=page.slice(page.indexOf("async function generateChatImage("));
 const projection=read("lib/chat/workspace-projection.ts"), hook=read("lib/chat/use-workspace-projection.ts");
 assert.match(fn,/imageStudioAccountId!==userId/);
 assert.match(fn,/abortRef\.current/);
 assert.match(fn,/URL\.createObjectURL\(blob\)/);
 assert.match(fn,/while\(next\.length>6\)/);
 assert.doesNotMatch(fn,/imageUrl:/);
 assert.match(projection,/preview\.accountId===userId&&preview\.chatId===activeChatId&&!index\.has\(preview\.messageId\)/);
 assert.match(hook,/const activeChatId=activeChat\?\.id/);
 assert.match(projection,/index\.set\(preview\.messageId,preview\)/);
 assert.match(hook,/\[imagePreviews,userId,activeChatId\]/);
 assert.match(projection,/const preview=previewByMessage\.get\(m\.id\)/);
 assert.match(route,/!isCoreOwnerId\(user.id\)/);
 assert.match(route,/!ownerImageQuotaDisabled\(provider\)/);
 assert.match(route,/reserveRequest\(user.id,"image"/);
 assert.match(read("components/Composer.tsx"),/imageReservation\?"?/);
});

test("a stale persistence account is refused before budget work or generation",()=>{
 const page=read("lib/chat/workspace-image.ts"),route=read("app/api/image/generate/route.ts");
 assert.match(page,/"X-Nexus-Persist-Image":"true","X-Nexus-Image-Account":accountId/);
 const accountGuard=route.indexOf('if(persist&&!matchesImageAccount(user.id,req.headers.get("X-Nexus-Image-Account")))');
 assert.ok(accountGuard>=0&&accountGuard<route.indexOf("await reserveRequest("));
 assert.match(route,/reply\("account_changed",409\)/);
 assert.match(route,/!isCoreOwnerId\(user.id\)/);
 assert.match(route,/NEXUS_IMAGE_STORAGE_WRITE_ENABLED==="true"&&persist/);
 assert.match(read("components/Composer.tsx"),/hesabına özel sohbet geçmişine kaydedilir/);
});

test("wrong chat endpoint blocks explicit image requests before planner, provider and budget",()=>{
 const route=chatPipelineSource();
 const guard=route.indexOf("&&imageCreationPrompt(latestUserQuery)");
 assert.ok(guard>route.indexOf("supabase.auth.getUser()"));
 assert.ok(guard<route.indexOf("const configuredKey"));
 assert.ok(guard<route.indexOf("await reserveCompletion("));
 assert.match(route,/recordImageDispatch\("blocked","wrong_endpoint"\)/);
 assert.match(route,/Görsel oluşturulmadı|görsel oluşturulmadı/);
 const page=read("lib/chat/workspace-image.ts");
 const fn=page.slice(page.indexOf("async function generateChatImage("));
 assert.doesNotMatch(fn,/\/api\/chat|await send\(/);
 const image=read("app/api/image/generate/route.ts");
 assert.match(image,/recordImageDispatch\("success",assetId\?"persisted":"session_preview"\)/);
 assert.match(image,/X-Nexus-Tool-Dispatch/);
});
