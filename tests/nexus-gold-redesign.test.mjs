import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("shared gold identity is applied to public and authenticated surfaces",()=>{
 const svg=read("public/icon.svg");
 assert.match(svg,/#ffd500/);assert.match(svg,/#fff/);assert.match(svg,/#080808/);
 assert.match(read("app/layout.tsx"),/nexus-brand\.css/);
 for(const p of ["app/login/page.tsx","app/welcome/WelcomeContent.tsx","components/MessageList.tsx","components/TopBar.tsx","app/plans/page.tsx","app/help/HelpContent.tsx"])assert.match(read(p),/NexusWordmark/,p);
});
test("functional chat remains composed of existing controls and real starter actions",()=>{
 const home=read("app/ChatWorkspace.tsx"),actions=read("components/NexusHomeActions.tsx");
 for(const component of ["TopBar","Composer","MessageList","CanvasPanel","LiveVoiceModal"])assert.ok(home.includes("<"+component));
 assert.match(home,/<StudentWorkspaceNav/);
 assert.match(read("lib/chat/workspace-composer.ts"),/planWorkMessage\(input,activeChat.messages\)/);
 assert.doesNotMatch(home,/<NexusHomeActions/);
 assert.match(read("components/StarterPrompts.tsx"),/if\(area==="work"\)return/);
 assert.match(read("components/Sidebar.tsx"),/isAdmin&&<Link href="\/admin"/);
 assert.doesNotMatch(home,/NexusHomeRail/);
 assert.doesNotMatch(actions,/Görsel oluştur|Görsel üret/);
 assert.match(read("components/Sidebar.tsx"),/href="\/help"/);
 assert.match(read("app/nexus-brand.css"),/@media\(max-width:820px\)/);
});
