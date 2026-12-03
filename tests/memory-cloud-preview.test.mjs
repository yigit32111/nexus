import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("memory preview is explicit and account-keyed, never auto-imported",()=>{
 const preview=read("components/MemoryCloudPreview.tsx");
 assert.match(preview,/window\.confirm\(/);
 assert.match(preview,/clear\?snapshot\.revision===0:snapshot\.revision!==0/);
 assert.match(preview,/saveMemorySnapshot\(accountId,\{revision:snapshot\.revision,records:next\}/);
 assert.match(preview,/request\.current\?\.abort\(\)/);
 assert.match(preview,/Bu ayrı kopya otomatik senkronize edilmez/);
 assert.match(read("components/SettingsModal.tsx"),/<MemoryCloudPreview key=\{accountId\} accountId=\{accountId\}/);
 assert.match(read("app/page.tsx"),/<SettingsModal\s+accountId=\{userId\}/);
});
