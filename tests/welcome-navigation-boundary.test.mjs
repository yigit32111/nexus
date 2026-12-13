import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
test("public welcome navigation uses full documents across nonce-protected boundaries",()=>{
 for(const [path,count] of [["app/login/page.tsx",2],["app/welcome/WelcomeContent.tsx",3]]){
  const s=readFileSync(new URL("../"+path,import.meta.url),"utf8");
  assert.equal((s.match(/<Link\b[^>]*href="\/welcome"/g)||[]).length,0);
  assert.equal((s.match(/<a\b[^>]*href="\/welcome"/g)||[]).length,count);
 }
});
