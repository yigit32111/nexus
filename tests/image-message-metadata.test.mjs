import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {imageAssetId,imageAssetUrl} from "../lib/providers/image-assets.ts";
import {normalizeAccountStatus} from "../lib/core/account-bootstrap.ts";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("persisted image metadata accepts opaque UUIDs, not external URLs",()=>{
 const id="00000000-0000-4000-8000-000000000001";
 assert.equal(imageAssetId(id),id);
 assert.equal(imageAssetUrl(id),"/api/image/assets/"+id);
 assert.equal(imageAssetId("https://example.test/image.jpg"),undefined);
 assert.equal(imageAssetId("../"+id),undefined);
 assert.match(read("lib/nexus-utils.ts"),/imageAssetId: m.role==="assistant"\?imageAssetId\(m.imageAssetId\):undefined/);
});
test("chat stores asset identifier separately from transient object URL",()=>{
 const page=read("lib/chat/workspace-image.ts"), session=read("lib/chat/use-workspace-session.ts"), projection=read("lib/chat/workspace-projection.ts");
 assert.match(page,/imageAssetId\(response.headers.get\("X-Nexus-Image-Asset"\)\)/);
 assert.match(page,/imageAssetId:assetId/);
 assert.match(projection,/imageHistoryAccountId===userId&&m.role==="assistant"\?imageAssetUrl\(m.imageAssetId\)/);
 assert.match(projection,/return preview\?\{...m,imageUrl:preview.url\}/);
 assert.match(session,/setImageHistoryAccountId\(status.imageHistoryAccountId\)/);
 assert.equal(normalizeAccountStatus({accountId:"owner",imageHistoryEnabled:true},"owner").imageHistoryAccountId,"owner");
 assert.equal(normalizeAccountStatus({accountId:"other",imageHistoryEnabled:true},"owner").imageHistoryAccountId,"");
 assert.match(session,/setImageHistoryAccountId\(""\)/);
 const renderer=read("components/MessageList.tsx");
 assert.match(renderer,/onError=\{\(\)=>setFailed\(true\)\}/);
 assert.match(renderer,/Kaydedilmiş görsel şu anda görüntülenemiyor/);
 assert.match(renderer,/caption=\{cleanContent\}/);
});
test("public share payload excludes private image identifiers",()=>{
 const share=read("app/api/share/route.ts");
 assert.match(share,/map\(\(m: any\) => \(\{ role: m.role, content: m.content.slice\(0, 24000\) \}\)\)/);
 assert.doesNotMatch(share,/imageAssetId/);
});
