import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("public Floorplan adds a single preview without replacing existing landing sections",()=>{
 const page=read("app/welcome/WelcomeContent.tsx");
 assert.equal(page.split("<FloorplanPreview/>").length,2);
 for(const name of ["nav","hero","contentGrid","bottom","footer"])assert.ok(page.includes("s."+name));
 assert.ok(page.indexOf("<FloorplanPreview/>")<page.indexOf("<section className={s.bottom}>"));
});
test("public Floorplan is an explicitly illustrative and interactive map, separate from private source metadata",()=>{
 const preview=read("components/FloorplanPreview.tsx");
 assert.ok(preview.includes("Temsili mimari önizleme"));
 assert.ok(preview.includes("yalnızca sistem sahibine"));
 assert.ok(preview.includes("aria-pressed={selected===id}"));
 assert.ok(preview.includes("onClick={()=>setSelected(id)}"));
 assert.ok(!preview.includes("generated/map.json"));
 assert.ok(!preview.includes("FloorplanExplorer"));
 assert.ok(!preview.includes("/api/"));
 assert.ok(!preview.includes("process.env"));
 assert.ok(read("app/admin/floorplan/page.tsx").includes("if(!admin||!isCoreOwnerId(admin.id))notFound()"));
});
