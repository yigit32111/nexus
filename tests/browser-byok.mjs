import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {build} from "esbuild";
import {chromium,webkit} from "playwright";
const account=randomUUID(),connection=randomUUID(),secret=randomUUID();
const result=await build({
 stdin:{resolveDir:process.cwd(),loader:"tsx",contents:`
 import {createRoot} from "react-dom/client";
 import {useState} from "react";
 import {InterfaceLanguageProvider,LanguageSwitch} from "./components/InterfaceLanguage";
 import Connections from "./components/PersonalConnections";
 import {ModelPicker} from "./components/ModelPicker";
 import {usePersonalModels} from "./lib/ai/use-personal-models";
 import {chooseContext} from "./lib/ai/consent";
 const account="${account}", noop=()=>{};
 function Fixture(){
  const [prefs,set]=useState({model:"auto"});
  const [opened,open]=useState(false);
  const {models}=usePersonalModels(account,true,prefs.model,set,noop,false);
  function choose(model){set({model});}
  return <InterfaceLanguageProvider><LanguageSwitch/>
    <ModelPicker dropdownOpen={opened} setDropdownOpen={open} selectedModelId={prefs.model} provider="nexus"
      models={models||[]} modelsError="" hasPro={false} favoriteModelIds={[]} onSelectModel={choose} onToggleFavorite={noop} onRefreshModels={noop}/>
    <output>{prefs.model}</output><Connections account={account} selected={prefs.model} choose={choose}/>
    <button onClick={()=>chooseContext("OpenAI",true).then(v=>window.consent=v)}>Share</button>
   </InterfaceLanguageProvider>
 }
 createRoot(document.body).render(<Fixture/>);`},
 bundle:true,jsx:"automatic",write:false,outdir:"fixture",define:{"process.env.NODE_ENV":'"production"'},
 plugins:[{name:"image",setup(b){b.onResolve({filter:/^next\/image$/},()=>({path:"img",namespace:"mock"}));b.onLoad({filter:/.*/,namespace:"mock"},()=>({contents:"export default ()=>null;"}));}}],
});
for(const engine of [chromium,webkit]){
 const browser=await engine.launch();
 try{
  const page=await browser.newPage({viewport:{width:320,height:720}});
  page.setDefaultTimeout(8000);
  let linked=false,defaultModel="auto",failSave=true;
  const errors=[];
  page.on("pageerror",e=>errors.push(e.name));
  await page.route("**/*",async route=>{
   const request=route.request(),path=new URL(request.url()).pathname;
   if(path==="/")return route.fulfill({contentType:"text/html",body:'<!doctype html><style>*{box-sizing:border-box}body{margin:10px}</style><body></body>'});
   if(!path.startsWith("/api/byok/"))return route.abort();
   assert.equal(request.headers()["x-nexus-chat-account"],account);
   if(request.method()==="POST"){
    assert.ok(request.postDataJSON().key===secret);
    linked=true;
   }
   if(request.method()==="DELETE"){linked=false;defaultModel="auto";}
   if(path.endsWith("/preferences")&&request.method()==="PUT"){
    if(failSave)return route.fulfill({status:409,json:{code:"UNVERIFIED"}});
    defaultModel=request.postDataJSON().model;
   }
   const row={id:connection,label:"Demo",provider:"openai",last_four:secret.slice(-4),enabled:true,status:"CONNECTED",verified_at:new Date().toISOString(),models:[{id:"gpt-test"}],budget:{threshold:90,daily:null,monthly:null,perRequest:null,paused:false}};
   return route.fulfill({json:{accountId:account,defaultModel,enabled:["openai"],accepting:true,summary:{rows:[]},connections:linked?[row]:[],models:linked?[{name:"Test personal",id:"byok/openai/"+connection+"/gpt-test",personal:true}]:[]}});
  });
  await page.goto("http://127.0.0.1/");
  for(const file of result.outputFiles)if(file.path.endsWith(".css"))await page.addStyleTag({content:file.text});
  await page.addScriptTag({content:result.outputFiles.find(f=>f.path.endsWith(".js")).text});
  const button=name=>page.getByRole("button",{name,exact:true});
  await button("Bağlan").first().click();
  const input=page.locator('input[type="password"]');
  await input.fill(secret);
  await input.press("Escape");
  await button("English").click();
  await button("Connect").first().click();
  assert.equal(await input.inputValue(),"");
  await input.fill(secret);
  await button("Verify connection").click();
  await button("Rotate key").waitFor();
  assert.equal(await page.locator("output").textContent(),"auto");
  assert.equal(await page.evaluate(v=>[document.body.innerHTML,JSON.stringify(localStorage),JSON.stringify(sessionStorage)].some(x=>x.includes(v)),secret),false);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  await page.locator(".model-switcher-btn").click();
  await page.getByText("Test personal",{exact:true}).click();
  assert.match(await page.locator("output").textContent(),/^byok\/openai/);
  await button("Share").click();
  await button("Only this message").click();
  await page.waitForFunction(()=>window.consent==="latest");
  const mount=async()=>{
   await page.reload();
   await page.addScriptTag({content:result.outputFiles.find(f=>f.path.endsWith(".js")).text});
   await page.locator("article select").first().waitFor();
  };
  await mount();
  const select=page.locator("article select").first(),id="byok/openai/"+connection+"/gpt-test";
  await select.selectOption(id);
  await page.getByRole("alert").waitFor();
  assert.equal(await page.locator("output").textContent(),"auto");
  assert.equal(await select.inputValue(),"");
  failSave=false;
  await select.selectOption(id);
  await page.waitForFunction(v=>document.querySelector("output").textContent===v,id);
  await mount();
  await page.waitForFunction(v=>document.querySelector("output").textContent===v,id);
  assert.equal(await select.inputValue(),id);
  page.once("dialog",d=>d.accept());
  await page.getByRole("button",{name:/^(Remove|Kaldır)$/}).first().click();
  await page.waitForFunction(()=>document.querySelector("output").textContent==="auto");
  assert.equal(linked,false);
  assert.deepEqual(errors,[]);
  console.log("OK BYOK fixture",engine.name());
 }finally{await browser.close();}
}
