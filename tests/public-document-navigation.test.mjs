import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
test("public navigation uses full documents across distinct nonce boundaries",()=>{
 for(const path of ["app/welcome/WelcomeContent.tsx","app/help/HelpContent.tsx","app/plans/page.tsx","app/login/page.tsx"]){
  const source=readFileSync(new URL("../"+path,import.meta.url),"utf8");
  assert.doesNotMatch(source,/from "next\/link"|<Link\b/,path);
  assert.match(source,/<a\b[^>]*href="\/(?:login|plans|help|welcome)"/,path);
 }
});
