import assert from "node:assert/strict";
import {chromium,webkit,devices} from "playwright";
const base=process.env.SMOKE_URL||"http://127.0.0.1:3000";
const modes=[{name:"Chromium desktop",engine:chromium,options:{viewport:{width:1280,height:720}}},{name:"WebKit iPhone 13 emulation",engine:webkit,options:devices["iPhone 13"]},{name:"WebKit 320px",engine:webkit,options:{viewport:{width:320,height:568},isMobile:true,hasTouch:true}}];
for(const mode of modes){
 const browser=await mode.engine.launch({headless:true});
 try{
  const context=await browser.newContext(mode.options);const page=await context.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(base+"/",{waitUntil:"domcontentloaded"});
  await page.getByRole("heading",{name:"Öğrenmeden inovasyona."}).waitFor();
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
  await page.goto(base+"/login",{waitUntil:"domcontentloaded"});
  await page.getByRole("heading",{name:"Welcome back.",exact:true}).waitFor();
  await page.goto(base+"/help",{waitUntil:"domcontentloaded"});
  await page.getByRole("heading",{name:"Help Center",exact:true}).waitFor();
  await page.goto(base+"/plans",{waitUntil:"domcontentloaded"});
  await page.getByRole("heading",{name:"Membership plans",exact:true}).waitFor();
  await page.getByRole("button",{name:"Türkçe",exact:true}).click();
  await page.getByRole("heading",{name:"Üyelik planları",exact:true}).waitFor();
  await page.goto(base+"/",{waitUntil:"domcontentloaded"});
  await page.getByRole("heading",{name:"Öğrenmeden inovasyona.",exact:true}).waitFor();
  console.log("OK Turkish and English preference, reload and public navigation",mode.name);
  await page.getByRole("link",{name:"Yardım merkezine git"}).waitFor();
  assert.equal(await page.locator(".nexus-hero-mark img").getAttribute("src"),"/icon.svg");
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

