// Local render-count regression. Uses the real workspace, drafts and header.
// No timing assertions, network requests, live account or provider access.
import {build} from "esbuild";
import {chromium} from "playwright";
import {readFile} from "node:fs/promises";
import assert from "node:assert/strict";

const result=await build({
  stdin:{resolveDir:process.cwd(),contents:`
    import React from "react";
    import {createRoot} from "react-dom/client";
    import ChatWorkspace from "./app/ChatWorkspace";
    window.headerRenders=0;
    createRoot(document.body).render(React.createElement(ChatWorkspace));
  `},
  bundle:true, write:false, outdir:"fixture", platform:"browser", jsx:"automatic",
  define:{"process.env.NODE_ENV":'"production"'},
  plugins:[{name:"workspace-render",setup(builder){
    builder.onLoad({filter:/\/TopBar\.tsx$/},async({path})=>{
      const source=await readFile(path,"utf8");
      const marker="}: TopBarProps) {";
      assert.ok(source.includes(marker));
      return {loader:"tsx",contents:source.replace(marker,marker+"\n window.headerRenders++;")};
    });
    builder.onResolve({filter:/^next\/image$/},()=>({path:"image",namespace:"stub"}));
    builder.onLoad({filter:/.*/,namespace:"stub"},()=>({contents:"export default () => null;"}));
    builder.onResolve({filter:/^(next\/(dynamic|navigation)|.*\/(utils\/supabase\/client|account-session|use-turn-recovery|Sidebar|Composer|ChatWorkspaceTools|MessageList|LiveVoiceModal|StudentWorkspaceNav|ChatSpendingDialog|NexusMobileNav|CanvasPanel|GemModal|SettingsModal))$/},
      ()=>({path:"fixture",namespace:"render"}));
    builder.onLoad({filter:/.*/,namespace:"render"},()=>({resolveDir:process.cwd(),loader:"tsx",contents:`
      const router={};
      export const useRouter=()=>router, createClient=()=>({}), useTurnRecovery=()=>()=>{};
      export function watchAccount(client,events){
        const id="00000000-0000-4000-8000-000000000001";
        const controller=new AbortController();
        events.onUser({id});
        events.onReady(id,{
          cloudChatResult:{data:[],complete:true}, projectResult:{data:[]},
          cloudPrefsResult:{data:{prefs:{chatSpendingPreference:"capped"}}}
        },controller.signal);
        return ()=>controller.abort();
      }
      export function Composer({input,onInputChange,textareaRef}){
        return <textarea ref={textareaRef} value={input} onChange={e=>onInputChange(e.target.value)}/>;
      }
      const empty=()=>null;
      export default ()=>empty;
      export {empty as Sidebar,empty as renderGemIcon,empty as MessageList,empty as ChatProjectTools,
        empty as ChatFileDropOverlay,empty as NexusMobileNav,empty as LiveVoiceModal,
        empty as StudentWorkspaceNav,empty as ChatSpendingDialog,empty as CanvasPanel,
        empty as GemModal,empty as SettingsModal};
    `}));
  }}],
});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
try {
  const page=await browser.newPage();
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/*",r=>r.request().isNavigationRequest()
    ?r.fulfill({contentType:"text/html",body:"<!doctype html><body></body>"})
    :r.request().url()==="http://fixture.invalid/api/chat"
      ?r.fulfill({contentType:"application/json",body:'{"reply":"fixture"}'}):r.abort());
  await page.goto("http://fixture.invalid");
  await page.addScriptTag({content:result.outputFiles.find(file=>file.path.endsWith(".js")).text});
  const input=page.locator("textarea");
  await input.waitFor({timeout:10000});
  await page.locator(".model-switcher-btn").waitFor();
  const before=await page.evaluate(()=>window.headerRenders);
  assert.ok(before>0);
  await input.pressSequentially("nexus");
  assert.equal(await input.inputValue(),"nexus");
  const extra=await page.evaluate(()=>window.headerRenders)-before;
  console.log("Extra header renders for five draft keystrokes:",extra);
  await page.locator(".topbar-search input").fill("chat");
  assert.equal(await page.locator(".topbar-search input").inputValue(),"chat");
  assert.ok(await page.evaluate(()=>window.headerRenders)>before+extra);
  for(let i=0;i<2;i++){
    const previous=await page.evaluate(()=>performance.getEntriesByName("nexus.chat.ttfb")[0]?.startTime??-1);
    await page.evaluate(async()=>{await (await fetch("/api/chat",{method:"POST"})).json();});
    await page.waitForFunction(start=>performance.getEntriesByName("nexus.chat.ttfb")[0]?.startTime>start,previous,{timeout:5000});
  }
  const timing=await page.evaluate(()=>performance.getEntriesByType("measure")
    .filter(m=>m.name.startsWith("nexus.chat.")).map(m=>[m.name,m.duration]));
  assert.deepEqual(timing.map(([name])=>name),["nexus.chat.ttfb","nexus.chat.http"]);
  assert.ok(timing[0][1]>=0&&timing[1][1]>=timing[0][1]);
  assert.deepEqual(errors,[]);
  assert.equal(extra,0);
} finally {await browser.close();}
