import {pythonSandboxHtml,pythonSandboxPolicy} from "../lib/workspace/python-sandbox.ts";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {chromium,webkit,devices} from "playwright";
const base=process.env.SMOKE_URL||"http://127.0.0.1:3000";
const modes=[{name:"Chromium desktop",engine:chromium,options:{viewport:{width:1280,height:720}}},{name:"WebKit iPhone 13 emulation",engine:webkit,options:devices["iPhone 13"]},{name:"WebKit 320px",engine:webkit,options:{viewport:{width:320,height:568},isMobile:true,hasTouch:true}}];
for(const mode of modes){
 const browser=await mode.engine.launch({headless:true});
 try{
  const context=await browser.newContext(mode.options);const page=await context.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(base+"/",{waitUntil:"domcontentloaded"});
  const intro=page.locator(".nexus-startup-intro");
  await intro.waitFor({state:"visible"});
  await page.evaluate(()=>{
    Object.defineProperty(document,"visibilityState",{configurable:true,value:"hidden"});
    document.dispatchEvent(new Event("visibilitychange"));
    delete document.visibilityState;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  assert.equal(await intro.isVisible(),false,"backgrounding must dismiss the intro");
  assert.equal(await intro.locator("video").getAttribute("src"),null,"backgrounding must release media");
  await page.getByRole("heading",{name:"Öğrenmeden inovasyona."}).waitFor();
  assert.equal(await page.locator('main[data-nexus-page="public-welcome"]').count(),1);
  assert.equal(new URL(page.url()).pathname,"/");
  const landingSize=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:window.innerWidth}));
  assert.ok(landingSize.scroll<=landingSize.width+2,mode.name+" landing overflow");
  await page.getByRole("heading",{name:"NEXUS ile neler yapabilirsin?"}).waitFor();
  const layer=page.getByRole("group",{name:"Ürün özellikleri",exact:true}).getByRole("button",{name:"Araştırma",exact:true});
  await layer.click();
  await page.getByRole("heading",{name:"Kaynaklarla daha derine in.",exact:true}).waitFor();
  assert.equal(await layer.getAttribute("aria-pressed"),"true");
  console.log("OK nonce-protected landing hydration",mode.name);
  await page.getByRole("button",{name:"English",exact:true}).click();
  await page.getByRole("heading",{name:"From learning to innovation.",exact:true}).waitFor();
  await page.waitForFunction(()=>document.documentElement.lang==="en");
  await page.reload({waitUntil:"domcontentloaded"});
  await page.getByRole("heading",{name:"From learning to innovation.",exact:true}).waitFor();
  const assertNoReplay=async()=>assert.equal(await page.locator(".nexus-startup-intro").getAttribute("data-intro"),null,"intro restarted on "+page.url());
  await assertNoReplay();
  await page.goto(base+"/login",{waitUntil:"domcontentloaded"});
  await page.getByRole("heading",{name:"Welcome back.",exact:true}).waitFor();
  await assertNoReplay();
  await page.goto(base+"/help",{waitUntil:"domcontentloaded"});
  await page.getByRole("heading",{name:"Help Center",exact:true}).waitFor();
  await page.goto(base+"/plans",{waitUntil:"domcontentloaded"});
  await page.getByRole("heading",{name:"Membership plans",exact:true}).waitFor();
  await page.getByRole("button",{name:"Türkçe",exact:true}).click();
  await page.getByRole("heading",{name:"Üyelik planları",exact:true}).waitFor();
  await page.goto(base+"/",{waitUntil:"domcontentloaded"});
  await page.getByRole("heading",{name:"Öğrenmeden inovasyona.",exact:true}).waitFor();
  await assertNoReplay();
  console.log("OK Turkish and English preference, reload and public navigation",mode.name);
  await page.getByRole("link",{name:"Yardım merkezine git"}).waitFor();
  const brand=page.locator('header .nexus-wordmark img');
  await brand.waitFor({state:"visible"});
  assert.equal(await brand.getAttribute("src"),"/icon.svg");
  const artwork=page.locator('main[data-nexus-page="public-welcome"] section').first().locator('svg:has(linearGradient)');
  await artwork.waitFor({state:"visible"});
  assert.ok(await artwork.locator("g path").count()>0,mode.name+" landing artwork");
  await page.getByRole("link",{name:"NEXUS\u0027u kullanmaya başla",exact:true}).click();
  await page.waitForURL(base+"/login");
  console.log("OK public landing and sign-in navigation",mode.name);
  // Full navigation verifies authentication HTML, not merely the landing document's policy.
  const authResponse=await page.goto(base+"/login",{waitUntil:"domcontentloaded"});
  const authPolicy=authResponse?.headers()["content-security-policy"]??"";
  assert.match(authPolicy,/script-src 'self' 'nonce-/);
  const email=page.locator('input[type="email"]');const pass=page.locator('input[type="password"]');
  await email.waitFor({state:"visible"});await pass.waitFor({state:"visible"});
  const logo=page.getByRole("img",{name:"NEXUS logosu",exact:true});
  await logo.waitFor({state:"visible"});
  assert.equal(await logo.getAttribute("src"),"/icon.svg");
  await page.waitForFunction(()=>Array.from(document.images).some(i=>i.alt==="NEXUS logosu"&&i.complete&&i.naturalWidth>0));
  await page.getByRole("heading",{name:"Tekrar hoş geldin.",exact:true}).waitFor();
  console.log("OK branded welcome",mode.name);
  assert.equal(await email.isVisible(),true);assert.equal(await pass.isVisible(),true);
  await email.fill("mobile-test@example.invalid");await pass.fill("test-only-no-submit");
  const size=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:window.innerWidth,input:parseFloat(getComputedStyle(document.querySelector('input[type="email"]')).fontSize)}));
  assert.ok(size.scroll<=size.width+2,mode.name+" horizontal overflow: "+JSON.stringify(size));
  assert.ok(size.input>=16,mode.name+" login input font");
  const codeLabResult=await page.evaluate(()=>new Promise((resolve,reject)=>{
   const worker=new Worker("/nexus-code-worker.js",{type:"module"});
   const timer=setTimeout(()=>{worker.terminate();reject(Error("Code Lab worker timed out"));},7500);
   function close(){clearTimeout(timer);worker.terminate();}
   worker.onmessage=event=>{close();resolve(event.data);};
   worker.onerror=()=>{close();reject(Error("Code Lab worker failed to start"));};
   worker.postMessage('console.log(6 * 7, typeof fetch, typeof document)');
  }));
  assert.deepEqual(codeLabResult,{ok:true,text:"42 undefined undefined",truncated:false},mode.name+" Code Lab");
  console.log("OK isolated Code Lab worker",mode.name);
  await page.getByRole("button",{name:"Kayıt ol",exact:true}).click();
  await page.getByRole("button",{name:"HESAP OLUŞTUR",exact:true}).waitFor({state:"visible"});
  await page.goto(base+"/reset-password",{waitUntil:"domcontentloaded"});
  await page.getByText("Şifre sıfırlama oturumu bulunamadı veya süresi doldu.",{exact:false}).waitFor();
  assert.equal(await page.getByRole("button",{name:"ŞİFREYİ GÜNCELLE"}).isDisabled(),true);
  await page.getByRole("button",{name:"Giriş ekranına dön",exact:true}).click();
  await page.waitForURL(base+"/login");
  console.log("OK nonce-protected password reset without session",mode.name);
  await page.goto(base+"/workspace",{waitUntil:"domcontentloaded"});
  await page.locator('input[type="email"]').waitFor({state:"visible"});
  assert.equal(new URL(page.url()).pathname,"/login");
  const plansResponse=await page.goto(base+"/plans",{waitUntil:"domcontentloaded"});
  assert.match(plansResponse?.headers()["content-security-policy"]??"",/script-src 'self' 'nonce-/);
  await page.getByRole("heading",{name:"Üyelik planları"}).waitFor();
  await page.getByRole("heading",{name:"NEXUS Pro Plus"}).waitFor();
  for(const label of ["Pro üyeliği","Pro Plus üyeliği","Ek kredi"]){
    assert.equal(await page.getByRole("button",{name:label,exact:true}).isDisabled(),true);
  }
  await page.getByText("Ödemeler henüz açılmadı.").waitFor();
  const planSize=await page.evaluate(()=>({scroll:document.querySelector(".plans-page").scrollWidth,width:window.innerWidth}));
  assert.ok(planSize.scroll<=planSize.width+2,mode.name+" plans overflow");
  console.log("OK payment preview",mode.name);
  const helpResponse=await page.goto(base+"/help",{waitUntil:"domcontentloaded"});
  assert.match(helpResponse?.headers()["content-security-policy"]??"",/script-src 'self' 'nonce-/);
  await page.getByRole("heading",{name:"Yardım merkezi",exact:true}).waitFor();
  const faq=page.getByText("NEXUS Auto nedir?",{exact:true});
  await faq.click();
  await page.getByText("Auto, uygun ücretsiz modeller arasından seçim yapar.",{exact:false}).waitFor({state:"visible"});
  console.log("OK nonce-protected help and plans",mode.name);
  // A fresh document must carry its own nonce, including help/plans navigation.
  const plansDocument=page.waitForResponse(response=>response.request().isNavigationRequest()&&new URL(response.url()).pathname==="/plans"&&response.request().resourceType()==="document");
  await page.getByRole("link",{name:"Üyelik planları",exact:true}).click();
  const navigatedPlans=await plansDocument;
  assert.equal(navigatedPlans.status(),200);
  const plansNonce=navigatedPlans.headers()["content-security-policy"]?.match(/'nonce-([^']+)'/)?.[1];
  assert.ok(plansNonce);
  assert.notEqual(plansNonce,helpResponse?.headers()["content-security-policy"]?.match(/'nonce-([^']+)'/)?.[1]);
  await page.getByRole("heading",{name:"Üyelik planları",exact:true}).waitFor();
  const helpDocument=page.waitForResponse(response=>response.request().isNavigationRequest()&&new URL(response.url()).pathname==="/help"&&response.request().resourceType()==="document");
  await page.getByRole("link",{name:"Yardım merkezi",exact:true}).click();
  const navigatedHelp=await helpDocument;
  assert.equal(navigatedHelp.status(),200);
  const helpNonce=navigatedHelp.headers()["content-security-policy"]?.match(/'nonce-([^']+)'/)?.[1];
  assert.ok(helpNonce);
  assert.notEqual(helpNonce,plansNonce);
  await page.getByRole("heading",{name:"Yardım merkezi",exact:true}).waitFor();
  console.log("OK help/plans full-document nonce boundaries",mode.name);
  // The root is session-dependent: cross this boundary with a full document navigation,
  // not an automatically prefetched RSC response from the public information page.
  const rootDocument=page.waitForResponse(response=>response.request().isNavigationRequest()&&new URL(response.url()).pathname==="/"&&response.request().resourceType()==="document");
  await page.getByRole("link",{name:"NEXUS sohbet",exact:true}).click();
  const returned=await rootDocument;
  assert.equal(returned.status(),200);
  assert.match(returned.headers()["content-security-policy"]??"",/script-src 'self' 'nonce-/);
  await page.getByRole("heading",{name:"Öğrenmeden inovasyona."}).waitFor();
  console.log("OK public help to root full document boundary",mode.name);
  assert.deepEqual(errors,[],mode.name+" browser errors");
  console.log("OK browser",mode.name);await context.close();
 }finally{await browser.close()}
}


/* Actual CPython execution in the sandbox; fail release CI if the interpreter
 * cannot boot or if the sandbox can reach an application endpoint. */
for(const engine of [chromium,webkit]){
 const browser=await engine.launch({headless:true});
 try{
  const page=await browser.newPage();
  await page.goto(base+"/login",{waitUntil:"domcontentloaded"});
  // Real anonymous boundary, then exercise the production sandbox document
  // with its own CSP in a browser-only fixture. Never grant a server session.
  const sandbox=base+"/api/python-sandbox";
  assert.equal((await page.request.get(sandbox,{maxRedirects:0})).status(),401);
  await page.route(sandbox,route=>route.fulfill({
   contentType:"text/html; charset=utf-8",body:pythonSandboxHtml(),
   headers:{"Content-Security-Policy":pythonSandboxPolicy(),"X-Frame-Options":"SAMEORIGIN","Referrer-Policy":"no-referrer","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Permissions-Policy":"camera=(), microphone=(), geolocation=()"}
  }));
  const diagnostics=[];
  page.on("pageerror",e=>{if(diagnostics.length<20)diagnostics.push(String(e.message).slice(0,200));});
  page.on("requestfailed",r=>{if(diagnostics.length<20)diagnostics.push((new URL(r.url()).origin+" "+(r.failure()?.errorText??"failed")).slice(0,200));});
  const run=({source,packages,file})=>page.evaluate(({source,packages,file})=>new Promise((resolve,reject)=>{
   const frame=document.createElement("iframe");frame.setAttribute("sandbox","allow-scripts");frame.hidden=true;frame.src="/api/python-sandbox";
   const id="python-smoke";let stage="frame",sent=false;
   const ping=()=>{if(!sent)frame.contentWindow?.postMessage({type:"nexus-python-ping",id},"*");};
   const probe=setInterval(ping,250);
   const timer=setTimeout(()=>finish(null,Error("Python sandbox timed out: "+stage)),120000);
   function finish(value,error){clearTimeout(timer);clearInterval(probe);window.removeEventListener("message",receive);frame.remove();if(error)reject(error);else resolve(value);}
   function receive(event){
    if(event.source!==frame.contentWindow||event.origin!=="null"||event.data?.id!==id)return;
    if(event.data.type==="frame-ready"&&!sent){sent=true;clearInterval(probe);stage="worker";frame.contentWindow.postMessage({type:"nexus-python-run",id,source,stdin:"nexus-test",packages,file:file?{name:"data.csv",bytes:new TextEncoder().encode(file)}:undefined},"*");return;}
    if(event.data.type==="loading")stage=event.data.stage;
    if(event.data.type==="ready")stage="execution";
    if(event.data.type==="result")finish(event.data);
    if(event.data.type==="unavailable")finish(null,Error("Python runtime unavailable: "+stage+" / "+event.data.stage));
   }
   window.addEventListener("message",receive);

   frame.addEventListener("load",ping,{once:true});
   document.body.append(frame);
  }),{source,packages,file}).catch(error=>{console.error("Python browser diagnostics",engine.name(),diagnostics);throw error;});
  const source=["import statistics","import pandas as pd","import matplotlib.pyplot as plt","from numpy import array","print(statistics.mean([10, 20, 30]))","print(int(array([1,2,3]).sum()))","print(input())","df = pd.read_csv('/data/data.csv')","print(int(df['value'].sum()))","plt.plot(df['value'])"].join("\n");
  const result=await run({source,packages:["numpy","pandas","matplotlib"],file:"value\n3\n4\n5\n"});
  assert.equal(result.ok,true,JSON.stringify(result));
  assert.match(result.text,/20(?:\.0)?\s+6\s+nexus-test\s+12/);
  assert.equal(result.truncated,false);
  assert.equal(result.plots.length,1);assert.deepEqual(Array.from(result.plots[0].slice(0,8)),[137,80,78,71,13,10,26,10]);
  console.log("OK isolated CPython, data import and Matplotlib PNG",engine.name());
  // Retain the original real fetch assertion. A timeout is never a passing result.
  const network=await run({source:["import js","try:","    await js.fetch("+JSON.stringify(base+"/api/status")+")","    print('network unexpected')","except Exception:","    print('network blocked')"].join("\n"),packages:[],file:null});
  assert.equal(network.ok,true,JSON.stringify(network));assert.match(network.text,/network blocked/);assert.doesNotMatch(network.text,/network unexpected/);
  console.log("OK blocked application network",engine.name());
  // Independently probe native XHR, not the worker's new fetch guard. A real
  // loopback receiver detects even a request whose response is later blocked.
  let arrivals=0;
  const receiver=createServer((_req,res)=>{arrivals++;res.setHeader("Access-Control-Allow-Origin","*");res.end("probe");});
  try{
   await new Promise((resolve,reject)=>{receiver.once("error",reject);receiver.listen(0,"127.0.0.1",resolve);});
   const probeURL="http://127.0.0.1:"+receiver.address().port+"/python-isolation-probe";
   assert.equal(await (await fetch(probeURL)).text(),"probe");
   assert.equal(arrivals,1);
   const native=await run({source:["import js","xhr = js.XMLHttpRequest.new()","try:","    xhr.open('GET', "+JSON.stringify(probeURL)+", False)","    xhr.send()","    print('network unexpected')","except Exception:","    print('network blocked')"].join("\n"),packages:[],file:null});
   assert.equal(native.ok,true,JSON.stringify(native));assert.match(native.text,/network blocked/);assert.doesNotMatch(native.text,/network unexpected/);
   assert.equal(arrivals,1,"Python worker reached a forbidden network receiver");
   console.log("OK native XHR network isolation",engine.name());
  }finally{await new Promise(resolve=>{receiver.close(resolve);receiver.closeAllConnections();});}
 }finally{await browser.close()}
}
