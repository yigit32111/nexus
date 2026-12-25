// Run from the checkout being measured. No external page, accounts, fonts or provider calls.
// Default mode checks behavior and row counts in CI. --measure also works on the original UI.
import assert from "node:assert/strict";
import {build} from "esbuild";
import {chromium} from "playwright";
import {readFile} from "node:fs/promises";
import {percentiles} from "./performance-samples.mjs";

const measure=process.argv.includes("--measure");
const bundle=await build({
  stdin:{resolveDir:process.cwd(),loader:"tsx",contents:`
    import {createRoot} from "react-dom/client";
    import {flushSync} from "react-dom";
    import {MessageList} from "./components/MessageList";
    import {ChatHistory} from "./components/ChatHistory";
    import {selectVisibleChats} from "./lib/chat/workspace-projection";
    const root=createRoot(document.getElementById("root"));
    const endRef={current:null};
    const time=1700000000000;
    const noop=()=>{};
    const messages=Array.from({length:200},(_,i)=>({
      id:"m"+i,role:i%2?"assistant":"user",createdAt:time+i,
      content:i%2?"**Örnek** "+i+" metin [1].":"Soru "+i,
      webSources:i%2?[{title:"Sentetik kaynak",url:"https://fixture.invalid/doc",snippet:"Örnek metin."}]:undefined
    }));
    const chats=Array.from({length:150},(_,i)=>({
      id:"c"+i,title:"Sohbet "+i,updatedAt:time-i,messages:i?[]:messages
    }));
    window.draw=(mode,version,done=false)=>{
      const history=mode==="history";
      const click=(value)=>window.lastAction=[version,value];
      const start=performance.now();
      let view;
      if(history){
        const current=[{...chats[0],title:"Sohbet sürüm "+version},...chats.slice(1)];
        view=<ChatHistory searching={false} archiveView={false} onToggleArchiveView={noop}
          visibleChats={selectVisibleChats(current,"chat",false,"","")} activeId="c0"
          draftIds={new Set(version%2?["c2"]:[])} onMoveChat={chat=>click(chat.id)}
          onRenameChat={chat=>click(chat.title)} onSelectChat={id=>click(id)}
          onDeleteChat={id=>click(id)} onToggleChatFlag={id=>click(id)}/>;
      }else{
        const updated=mode==="stream"?[...messages.slice(0,-1),{...messages.at(-1),content:"Parça "+version}]:messages;
        view=<MessageList activeChat={{...chats[0],messages:updated}} email="fixture@example.invalid"
          busy={!done} streamingMessageId={done?null:"m199"} endRef={endRef}
          onCopyText={text=>click(text)} onEditMessage={m=>click(m.id)}
          onSpeakText={text=>click(text)} onFeedback={(m,v)=>click(m.id+v)}
          onRegenerate={()=>click("regen")} onForkMessage={m=>click(m.id)}
          onOpenCanvas={doc=>click(doc.title)} onContinue={m=>click(m.id)}
          onQuickRefine={text=>click(text)} onSelectStarterPrompt={noop} onTriggerFileUpload={noop}/>;
      }
      flushSync(()=>root.render(view));
      void document.body.offsetHeight;
      return performance.now()-start;
    };
  `},
  outfile:"chat.js",platform:"browser",bundle:true,write:false,jsx:"automatic",define:{"process.env":"{}","process.env.NODE_ENV":'"production"'},
  plugins:[{name:"local-render",setup(builder){
    builder.onResolve({filter:/^next\/(image|dynamic)$/},({path})=>({path,namespace:"stub"}));
    builder.onLoad({filter:/.*/,namespace:"stub"},({path})=>({contents:path==="next/image"?"export default ()=>null":"export default ()=>()=>null"}));
    // Count real article and history row creation separately from timed runs.
    if(!measure)builder.onLoad({filter:/\/(MessageList|MessageRow|ChatHistory)\.tsx$/},async({path})=>{
      const code=await readFile(path,"utf8");
      return {loader:"tsx",contents:code.replace(/className=\{(`(?:message-row|chat-list-item) [^`]+`)\}/g,
        "className={(window.rows++,$1)}")};
    });
  }}],
});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined});
try{
  const page=await browser.newPage({viewport:{width:1280,height:800},timezoneId:"UTC",locale:"tr-TR"});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/*",route=>route.request().isNavigationRequest()
    ?route.fulfill({contentType:"text/html",body:'<!doctype html><style>.conversation-scroll,.chat-list{height:650px;overflow:auto}</style><div id="root"></div>'})
    :route.abort());
  await page.goto("http://fixture.invalid");
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  assert.deepEqual(errors,[]);
  const results={};
  for(const mode of ["history","draft","stream"]){
    const {initial,extra,samples}=await page.evaluate(({mode,measure})=>{
      window.rows=0;
      window.draw(mode,0);
      const initial=window.rows;
      window.rows=0;
      window.draw(mode,1);
      const extra=window.rows;
      const samples=[];
      if(measure){
        for(let i=2;i<12;i++)window.draw(mode,i);
        for(let i=12;i<72;i++)samples.push(window.draw(mode,i));
      }
      return {initial,extra,samples};
    },{mode,measure});
    const version=measure?71:1;
    if(mode==="history"){
      assert.equal(await page.locator(".chat-list-item").count(),150);
      assert.equal(await page.locator(".history-draft-label").count(),1);
      assert.ok((await page.locator(".chat-select").first().textContent()).includes("sürüm "+version));
      await page.locator(".chat-select").nth(1).click();
      assert.deepEqual(await page.evaluate(()=>window.lastAction),[version,"c1"]);
    }else{
      assert.equal(await page.locator(".message-row").count(),200);
      assert.equal(await page.locator(".typing-caret").count(),1);
      await page.locator(".user-message-toolbar button").first().click();
      assert.deepEqual(await page.evaluate(()=>window.lastAction),[version,"Soru 0"]);
      if(mode==="stream"){
        assert.ok((await page.locator(".message-row").last().textContent()).includes("Parça "+version));
        await page.evaluate(()=>window.draw("stream",72,true));
        assert.equal(await page.locator(".typing-caret").count(),0);
        await page.locator('.message-row [aria-label="Yararlı"]').first().click();
        assert.deepEqual(await page.evaluate(()=>window.lastAction),[72,"m1up"]);
      }
    }
    if(measure)results[mode]=percentiles(samples);
    else {
      if(mode!=="stream")assert.equal(initial,mode==="history"?150:200);
      assert.equal(extra,{history:2,draft:0,stream:1}[mode]);
      results[mode]={extra};
    }
  }
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({chromium:browser.version(),...results}));
}finally{await browser.close();}
