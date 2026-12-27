import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("workspace optional tools use individually lazy client modules",()=>{
 const page=read("app/workspace/WorkPanel.tsx");
 for(const tool of ["CodeLab","InteractiveChart","WorkspaceAssist","WorkflowBuilder","SpreadsheetPreview","StudentStudyLab","StudentStudyPlanner","StudentPdfNotebook","StudentDashboard","MathStudio","ScienceSimulator"]){
  assert.ok(page.includes('const '+tool+'=dynamic(()=>import("../../components/'+tool+'").then(m=>m.'+tool+'),{ssr:false,loading:ToolLoading})'),tool);
  assert.ok(!page.includes('import {'+tool+'} from'),tool);
 }
 assert.match(page,/role="status" className="nx-tool-card nx-no-print"/);
});
test("code lab defers first mount without unmounting on subsequent tab switches",()=>{
 const page=read("app/workspace/WorkPanel.tsx");
 assert.match(page,/useEffect\(\(\)=>\{if\(tab==="code"\)setCodeVisited\(true\);\},\[tab\]\)/);
 assert.match(page,/\(tab==="code"\|\|codeVisited\)&&<div hidden=\{tab!=="code"\}><CodeLab/);
 assert.match(page,/active=\{tab==="code"\}/);
 assert.match(read("components/CodeLab.tsx"),/currentRun\.current\?\.abort\(\);currentDraft\.current\?\.abort\(\)/);
});
