import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {buildFloorplan} from "../scripts/floorplan.mjs";
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("architecture scan extracts actual local imports, routes and service references without source contents",()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),"nexus-floorplan-"));
 try{
  const write=(p,s)=>{const dest=path.join(root,p);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,s)};
  write("app/page.tsx",'import {run} from "../lib/run"; fetch("/api/chat?key=DO_NOT_EXPOSE"); fetch("https://openrouter.ai/api/v1/chat/completions?token=SECRET_VALUE");');
  write("app/api/chat/route.ts",'export async function POST(){ return new Response("PRIVATE_CONTENT"); }');
  write("lib/run.ts",'export const run = true; import "./other";');
  write("lib/other.ts",'export const value=1;');
  write("lib/credentials.ts",'export const key="CREDENTIAL_VALUE";');
  write("lib/generated/map.ts",'export const generated=1;');
  write(".env",'SECRET_ENV=abc');
  const graph=buildFloorplan(root);
  const node=graph.nodes.find(n=>n.id==="app/api/chat/route.ts");
  assert.equal(node.route,"/api/chat");
  assert.deepEqual(node.methods,["POST"]);
  assert.ok(graph.edges.some(e=>e.from==="app/page.tsx"&&e.to==="lib/run.ts"&&e.kind==="import"));
  assert.ok(graph.edges.some(e=>e.from==="app/page.tsx"&&e.to===node.id&&e.kind==="request"));
  assert.ok(graph.edges.some(e=>e.from==="app/page.tsx"&&e.to==="service:OpenRouter"&&e.kind==="service"));
  const result=JSON.stringify(graph);
  for(const bad of ["DO_NOT_EXPOSE","SECRET_VALUE","PRIVATE_CONTENT","CREDENTIAL_VALUE","SECRET_ENV","credentials.ts","generated/map.ts"])assert.equal(result.includes(bad),false);
  assert.deepEqual(buildFloorplan(root),graph);
  assert.ok(graph.edges.every(e=>graph.nodes.some(n=>n.id===e.from)&&graph.nodes.some(n=>n.id===e.to)));
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
test("private map is guarded by server-side owner check and not emitted to public assets",()=>{
 const page=read("app/admin/floorplan/page.tsx"),admin=read("app/admin/page.tsx");
 assert.ok(page.includes('import "server-only"'));
 assert.ok(page.includes('export const dynamic="force-dynamic"'));
 assert.ok(page.includes("if(!admin||!isCoreOwnerId(admin.id))notFound()"));
 assert.ok(page.indexOf("if(!admin||!isCoreOwnerId(admin.id))notFound()")<page.indexOf("<FloorplanExplorer data="));
 assert.ok(admin.includes('{isCoreOwnerId(admin.id)&&<Link href="/admin/floorplan">'));
 assert.ok(read(".gitignore").includes("/lib/floorplan/generated/"));
 const scripts=JSON.parse(read("package.json")).scripts;
 for(const hook of ["prebuild","predev"])assert.ok(scripts[hook].split(" && ").includes("node scripts/floorplan.mjs"),hook);
});
