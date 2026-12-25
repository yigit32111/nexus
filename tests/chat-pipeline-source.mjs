import {readFileSync} from "node:fs";
import assert from "node:assert/strict";

const read = path => readFileSync(new URL("../"+path,import.meta.url),"utf8");

// Existing cross-stage order checks must follow the actual POST call sites.
// Read only the stages imported and awaited there, in invocation order.
export function chatPipelineSource(){
  const route = read("app/api/chat/route.ts");
  const modules = new Map(Array.from(
    route.matchAll(/import \{(\w+)\} from "\.\.\/\.\.\/\.\.\/(lib\/chat\/server\/\w+)";/g),
    ([,name,path]) => [name,path],
  ));
  const stages = [];
  const source = route.replace(/await (\w+)\([^;]+\);/g, (call,name)=>{
    assert.ok(modules.has(name), "Unexpected chat stage: "+name);
    stages.push(name);
    return call+"\n"+read(modules.get(name)+".ts");
  });
  assert.deepEqual(stages, ["validateChatRequest","planChat","prepareChatContext","authorizeChatModel",
    "routeChat","runChatInference","respondToChat"]);
  return source;
}
