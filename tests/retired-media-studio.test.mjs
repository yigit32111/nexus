import test from "node:test";
import assert from "node:assert/strict";
import {existsSync,readFileSync,readdirSync} from "node:fs";
import {join} from "node:path";
test("retired studio and generation endpoints remain removed",()=>{
 for(const path of ["app/studio/videos","app/api/video","app/api/admin/video-readiness","app/api/admin/video-reconciliation","components/VideoStudio.tsx","components/VideoWorkspace.tsx","lib/providers/openrouter-video-transport.ts","lib/providers/video-submit-pipeline.ts"])assert.equal(existsSync(path),false,path);
 for(const path of ["components/Sidebar.tsx","app/admin/page.tsx"])assert.doesNotMatch(readFileSync(path,"utf8"),/\/studio\/videos|VideoReadinessPanel|VideoReconciliationPanel/);
});
test("shared application entrypoints remain intact without a standalone image studio",()=>{
 for(const path of ["app/studio/images/page.tsx","components/ImageStudio.tsx","components/CommercialReadiness.tsx"])assert.equal(existsSync(path),false,path);
 for(const path of ["app/api/chat/route.ts","app/api/image/generate/route.ts","app/api/image/edit/route.ts","components/LiveVoiceModal.tsx","components/Sidebar.tsx","app/admin/page.tsx"])assert.equal(existsSync(path),true,path);
});
test("no runtime import or route references the retired subsystem",()=>{
 function scan(dir){
  for(const entry of readdirSync(dir,{withFileTypes:true})){
   const path=join(dir,entry.name);
   if(entry.isDirectory())scan(path);
   else if(/\.(ts|tsx|mjs|js)$/.test(entry.name))assert.doesNotMatch(readFileSync(path,"utf8"),/\/studio\/videos|\/api\/video\/|\/api\/admin\/video-(?:readiness|reconciliation)|NEXUS_VIDEO_[A-Z_]+|(?:from\s+|import\s*)["'][^"']*(?:\/video-[^"']+|\/openrouter-video-[^"']+|\/hybrid-video-screen|\/openai-video-moderation|\/local-media-inspector|\/Video(?:Workspace|Studio|Archive|ReadinessPanel|ReconciliationPanel))["']/,path);
  }
 }
 for(const dir of ["app","components","lib","scripts","utils","types"])scan(dir);
});
