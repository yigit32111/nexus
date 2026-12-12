import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("memory preview is explicit and account-keyed, never auto-imported",()=>{
 const preview=read("components/MemoryCloudPreview.tsx");
 assert.match(preview,/window\.confirm\(/);
 assert.match(preview,/if\(!snapshot\|\|snapshot\.revision!==0\)return/);
 assert.match(preview,/saveMemorySnapshot\(accountId,\{revision:snapshot\.revision,records:next\}/);
 assert.match(preview,/request\.current\?\.abort\(\)/);
 assert.match(preview,/Eski kayıtlar otomatik aktarılmaz/);
 assert.match(preview,/onRecall\(e.target.checked\)/);
 assert.match(preview,/snapshot.records.filter\(r=>r.id!==item.id\)/);
 assert.match(preview,/editMemoryRecord\(snapshot.records,edit.id,edit.text\)/);
 assert.match(preview,/approveMemoryRecord\(snapshot.records,id\)/);
 assert.match(read("components/SettingsModal.tsx"),/<MemoryCloudPreview key=\{accountId\} accountId=\{accountId\}/);
 assert.match(read("app/ChatWorkspace.tsx"),/<SettingsModal\s+accountId=\{userId\}/);
});
