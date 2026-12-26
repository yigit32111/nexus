// Measure the actual React history hook and message rows with synthetic data.
// Resolve components from cwd so two revisions can run this same harness.
import assert from "node:assert/strict";
import {build} from "esbuild";
import {chromium} from "playwright";

const compiled=await build({
  stdin:{resolveDir:process.cwd(),loader:"tsx",contents:`
    import {createRoot} from "react-dom/client";
    import {flushSync} from "react-dom";
    import {useChatHistory} from "./lib/chat/use-chat-history";
    import {MessageList} from "./components/MessageList";
    const root=createRoot(document.getElementById("root"));
    const account="synthetic", noop=()=>{}, db={};
    const owner={current:account};
    const time=1700000000000;
    const prefix="nexus_chats_v3_"+account;
    const set=Storage.prototype.setItem;
    const metrics={writes:0,units:0};
    Storage.prototype.setItem=function(key,value){
      if(this===localStorage&&key.startsWith(prefix)){
        metrics.writes++;
        metrics.units+=value.length;
      }
      set.call(this,key,value);
    };
    let state;
    function App({busy}){
      state=useChatHistory({userId:account,supabase:db,loading:false,busy,canvasAccountRef:owner,setNotice:noop,setSyncStatus:noop});
      return state.chats[0]? <MessageList activeChat={state.chats[0]} email="test@fixture.invalid"
        busy={busy} streamingMessageId={busy?"m399":null} onCopyText={noop} onEditMessage={noop}
        onSpeakText={noop} onFeedback={noop} onRegenerate={noop} onForkMessage={noop}
        onOpenCanvas={noop} onContinue={noop} onQuickRefine={noop} onSelectStarterPrompt={noop} onTriggerFileUpload={noop}/> : null;
    }
    window.runHistory=()=>{
      const rows=Array.from({length:24},(_,c)=>({
        id:"chat"+c,title:"Chat "+c,updatedAt:time-c,
        messages:Array.from({length:c===0?400:100},(_,i)=>({
          id:"m"+i,role:i%2?"assistant":"user",createdAt:time+i,content:"Row "+i+" in "+c+" "+"short text ".repeat(25)
        }))
      }));
      flushSync(()=>root.render(<App busy/>));
      flushSync(()=>state.setChats(rows));
      void document.body.offsetHeight;
      const samples=[];
      for(let i=0;i<48;i++){
        const t=performance.now();
        flushSync(()=>state.setChats(previous=>previous.map((c,index)=>index?c:{
          ...c, updatedAt:time+i+1,messages:[...c.messages.slice(0,-1),{...c.messages.at(-1),content:"synthetic "+i}]
        })));
        void document.body.offsetHeight;
        samples.push(performance.now()-t);
      }
      flushSync(()=>root.render(<App busy={false}/>));
      window.dispatchEvent(new Event("pagehide"));
      const stored=JSON.parse(localStorage.getItem(prefix)??"[]");
      return {...metrics,samples,chatCount:stored.length,last:stored[0]?.messages.at(-1)?.content};
    };
  `},
  outfile:"history.js",platform:"browser",bundle:true,write:false,jsx:"automatic",
  define:{"process.env":"{}","process.env.NODE_ENV":'"production"'},
  plugins:[{name:"offline",setup(builder){
    builder.onResolve({filter:/^next\/(image|dynamic)$/},({path})=>({path,namespace:"stub"}));
    builder.onLoad({filter:/.*/,namespace:"stub"},({path})=>({contents:path==="next/image"?"export default ()=>null":"export default ()=>()=>null"}));
  }}],
});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined});
try{
  const page=await browser.newPage({viewport:{width:1280,height:800},timezoneId:"UTC",locale:"tr-TR",serviceWorkers:"block"});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/*",route=>route.request().isNavigationRequest()
    ?route.fulfill({contentType:"text/html",body:'<!doctype html><style>.conversation-scroll{height:650px;overflow:auto}</style><div id="root"></div>'})
    :route.abort());
  await page.goto("http://fixture.invalid");
  await page.addScriptTag({content:compiled.outputFiles[0].text});
  const cdp=await page.context().newCDPSession(page);
  async function heap(){
    await cdp.send("HeapProfiler.collectGarbage");
    return (await cdp.send("Runtime.getHeapUsage")).usedSize;
  }
  const before=await heap();
  const result=await page.evaluate(()=>window.runHistory());
  const retained=(await heap())-before;
  assert.deepEqual(errors,[]);
  assert.equal(await page.locator(".message-row").count(),400);
  assert.equal(result.chatCount,24);
  assert.equal(result.last,"synthetic 47");
  console.log(JSON.stringify({chromium:browser.version(),...result,retained}));
}finally{await browser.close()}
