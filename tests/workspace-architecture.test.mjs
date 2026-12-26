import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {workspaceAreaPath} from "../lib/chat/conversation-area.ts";

test("the view delegates submission and history to the modules checked by the dispatch guards",()=>{
  const source=readFileSync(new URL("../app/ChatWorkspace.tsx",import.meta.url),"utf8");
  for(const name of ["createWorkspaceSender","useWorkspaceChats","useWorkspaceTurns"]){
    assert.match(source,new RegExp("="+name+"\\("));
  }
  assert.doesNotMatch(source,/fetch\(\s*["']\/api\/chat/);
});
test("area changes and recovered turns preserve the route, unrelated flags and anchor",()=>{
  const url="https://fixture.invalid/app?other=1&mode=work#target";
  assert.equal(workspaceAreaPath(url,"work"),"/app?other=1&mode=work#target");
  assert.equal(workspaceAreaPath(url,"chat"),"/app?other=1#target");
  assert.equal(workspaceAreaPath("https://fixture.invalid/","work"),"/?mode=work");
});
