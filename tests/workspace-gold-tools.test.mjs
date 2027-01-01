import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {workspaceTools,workspaceToolFromHash,workspaceToolHref} from "../components/WorkspaceToolCatalog.ts";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("all fourteen workspace tools have whitelisted direct navigation",()=>{
 assert.deepEqual(workspaceTools.map(t=>t.id),["science-simulator","math-studio","student-dashboard","pdf-reader","planner","study","projects","research","chart","code","files","compare","agent","workflow"]);
 for(const t of workspaceTools){
  assert.equal(workspaceToolHref(t.id),"/workspace#"+t.id);
  assert.equal(workspaceToolFromHash("#"+t.id),t.id);
 }
 for(const unknown of ["","#invalid","#/admin","#https://example.com"])assert.equal(workspaceToolFromHash(unknown),"projects");
});
test("Work uses a single conversation with no launcher and preserves its gold theme",()=>{
 const page=read("app/workspace/WorkPanel.tsx"),menu=read("components/WorkspaceToolMenu.tsx"),css=read("app/workspace/workspace.css");
 assert.doesNotMatch(read("components/Sidebar.tsx"),/workspaceTools\.map|work-tool-list|Çalışma araçları/);
 assert.doesNotMatch(menu,/workspaceTools\.map|workspaceToolHref|showModal\(|<dialog/);
 assert.match(page,/workspaceTools\.find/);
 assert.match(read("components/NexusMobileNav.tsx"),/href="\/workspace"/);
 assert.ok(!read("components/Sidebar.tsx").includes("<WorkspaceToolMenu"));
 assert.ok(read("components/Sidebar.tsx").includes('href="/workspace"'));
 assert.ok(!page.includes("nx-workspace-sidebar")&&!css.includes("nx-dock-frame"));
 assert.doesNotMatch(read("components/NexusHomeActions.tsx"),/<WorkspaceToolMenu/);
 assert.ok(css.includes("var(--accent)"));
 assert.ok(!css.includes("#818cf8")&&!css.includes("#202b3d"));
 assert.ok(page.includes("transfer?.accountId === uid"));
});
