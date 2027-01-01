import {checkInlineWork} from "./browser-inline-work.mjs";
import {checkComposerDrafts} from "./browser-composer-drafts.mjs";
import {checkCanvasSync} from "./browser-canvas-sync.mjs";
import {checkCitationReview} from "./browser-citation-review.mjs";
import {checkWorkRecovery} from "./browser-work-recovery.mjs";
import {checkBackup} from "./browser-backup.mjs";
import { checkMobile } from "./browser-mobile.mjs";
import { checkChatDeletion, checkHistorySearch, historyFixture } from "./browser-history.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium, webkit } from "playwright";
import {landingSecurityHeaders} from "../lib/core/content-security-policy.ts";
import {createDurableBrowserFixture} from "./browser-durable-fixture.mjs";

const base = process.env.SMOKE_URL || "http://127.0.0.1:3001";
const html = await readFile(".next/server/app/workspace.html", "utf8");
// Use trusted build output only. This fixture exercises browser compatibility with
// the proposed document policy, not the production proxy or authenticated SSR.
async function fulfillNonceDocument(route,source){
 const {headers,policy}=landingSecurityHeaders(new Headers(),false);
 const nonce=headers.get("x-nonce");
 const html=source.replace(/<script(?=[\s>])/gi,'<script nonce="'+nonce+'"');
 await route.fulfill({contentType:"text/html",headers:{"Content-Security-Policy":policy,"Cache-Control":"private, no-store"},body:html});
}
const engine = process.env.SMOKE_BROWSER === "webkit" ? webkit : chromium;
const browser = await engine.launch();
try {
  // Startup is covered separately. Reload-heavy draft tests need editable, non-inert controls.
  const context = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block" });
  const user = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated" };
  const session = { access_token: "fixture-token", refresh_token: "fixture-refresh", expires_at: Math.floor(Date.now() / 1000) + 3600, user };
  const cookie = { name: "sb-example-auth-token", value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"), url: base };
  const home = await readFile(".next/server/app/index.html", "utf8");
  await checkInlineWork(browser,base,{cookie,user,renderHome:route=>fulfillNonceDocument(route,home)});
  await checkMobile(browser, base, { cookie, user, renderHome: route => fulfillNonceDocument(route, home) });
  await checkComposerDrafts(browser,base,{cookie,user,renderHome:route=>fulfillNonceDocument(route,home)});
  await checkBackup(browser, base, { cookie, user, renderHome: route => fulfillNonceDocument(route, home) });
  await context.addCookies([cookie]);
  await checkWorkRecovery(context, base, user, route => fulfillNonceDocument(route, html));
  const page = await context.newPage();
  // Render the production client bundle with a fake session. The HTTP smoke suite tests the real middleware separately.
  await page.route(base + "/workspace", route => fulfillNonceDocument(route,html));
  await page.route("https://example.supabase.co/**", route => route.fulfill({
    headers: { "access-control-allow-origin": "*" },
    json: route.request().url().includes("/auth/v1/user") ? user : [],
  }));

  await page.route(base+"/api/chat/turns",route=>route.fulfill({json:{accountId:user.id,job:null,chat:null}}));
  for(const endpoint of ["status","models"])await page.route(base+"/api/"+endpoint,route=>route.fulfill({json:{accountId:user.id,models:[],model:"auto",configured:true,plan:"pro"}}));
  const prompts = [];
  await page.route(base + "/api/chat", route => {
    const request = route.request().postDataJSON();
    prompts.push(request);
    return route.fulfill({ json: {
      model: request.excludeModel ? "fixture/second" : "fixture/first",
      reply: "Örnek yanıt " + prompts.length,
    } });
  });

  const workspaceResponse=await page.goto(base + "/workspace#code");
  assert.match(workspaceResponse?.headers()["content-security-policy"]??"",/script-src 'self' 'nonce-/);
  // A harmless marker verifies that an unapproved inline script cannot execute.
  assert.equal(await page.evaluate(()=>{
    const script=document.createElement("script");
    script.textContent="document.documentElement.dataset.nexusCspFixture = 'ran'";
    document.head.append(script);script.remove();
    return document.documentElement.dataset.nexusCspFixture??null;
  }),null);
  console.log("OK workspace fixture rejects unapproved inline script");
  const panel=page.getByRole("region",{name:"Çalışma sonuçları"});
  const openFromWork=async request=>{
    await page.locator(".composer-box textarea").fill(request);
    await page.getByTitle("Gönder",{exact:true}).click();
    assert.equal(await page.locator(".composer-box textarea").inputValue(),"");
  };
  await panel.getByText("Code Lab",{exact:true}).waitFor();
  assert.equal(await page.locator(".sidebar .work-tool-list").count(),0);
  const runtime=page.getByLabel("Çalıştırma ortamı",{exact:true});
  await runtime.waitFor({state:"visible"});
  assert.equal(await runtime.inputValue(),"python","Python is the default Code Lab runtime");
  await page.getByLabel("Python",{exact:true}).waitFor({state:"visible"});
  await runtime.selectOption("numeric");
  await page.getByLabel("Sayısal kod",{exact:true}).waitFor({state:"visible"});
  assert.ok(await panel.getByText("Code Lab",{exact:true}).isVisible());
  for(const width of [320,390,1280]){
    await page.setViewportSize({width,height:740});
    const size=await page.locator(".conversation-scroll .nx-inline").evaluate(el=>({scroll:el.scrollWidth,width:el.clientWidth}));
    assert.ok(size.scroll<=size.width+2,`workspace overflow at ${width}: ${JSON.stringify(size)}`);
  }
  assert.equal(await page.locator(".nx-dock-frame, .nx-workspace-version").count(),0);
  await openFromWork("Multi-AI aç");
  await page.getByLabel("Karşılaştırma sorusu").fill("Örnek konu");
  await page.getByRole("button", { name: "İlk modeli çalıştır" }).click();
  await page.getByRole("heading", { name: "fixture/first" }).waitFor();
  await page.getByRole("button", { name: "İkinci modeli çalıştır" }).click();
  await page.getByRole("heading", { name: "fixture/second" }).waitFor();
  assert.equal(prompts[0].messages[0].content, prompts[1].messages[0].content);
  assert.equal(prompts[1].excludeModel, "fixture/first");
  assert.equal(prompts[1].preferences.memoryMode, "off");
  assert.equal(prompts[1].preferences.webAccess, false);
  await page.getByRole("button", { name: "Karşılaştırmalı özet oluştur" }).click();
  await page.getByRole("button", { name: "Özeti dosyaya aktar" }).click();
  assert.equal(await page.getByLabel("Dosya içeriği").inputValue(), "Örnek yanıt 3");

  await openFromWork("Agent Mode aç");
  await page.getByLabel("Yazı konusu").fill("Bahçe");
  await page.getByRole("button", { name: "Plan oluştur" }).click();
  await page.getByRole("heading", { name: "Yazı planı" }).waitFor();
  assert.equal(prompts.length, 4);
  await page.getByRole("button", { name: "Planı onayla ve taslağı yaz" }).click();
  await page.getByRole("heading", { name: "Yazı taslağı" }).waitFor();
  assert.match(prompts[4].messages[0].content, /Örnek yanıt 4/);

  // Incomplete model output must never become an approved agent plan.
  await page.route(base + "/api/chat", route => route.fulfill({json:{model:"fixture/first",reply:"Eksik taslak",completionNotice:"Sınır"}}));
  await page.getByLabel("Yazı konusu").fill("Eksik yanıt testi");
  await page.getByRole("button", { name: "Plan oluştur" }).click();
  await page.getByText("Model yanıtı tamamlanmadı. Tekrar deneyebilirsin.",{exact:true}).waitFor();
  assert.equal(await page.getByRole("heading",{name:"Yazı planı"}).count(),0);
  await page.unroute(base + "/api/chat");

  await openFromWork("Code Lab aç");
  await page.getByLabel("Sayısal kod").fill("print(6*7)");
  await page.getByRole("button", { name: "Çalıştır", exact: true }).click();
  assert.equal(await page.locator("pre[aria-live]").textContent(), "42");
  const downloadEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Çıktıyı indir" }).click();
  assert.equal((await downloadEvent).suggestedFilename(), "nexus-kod-ciktisi.txt");
  await page.getByRole("button", { name: "Dosyaya aktar" }).click();
  assert.equal(await page.getByLabel("Dosya içeriği").inputValue(), "42");
  console.log("OK workspace browser: comparison, synthesis, artifact transfer, agent approval, Code Lab");

  const documentSource = "# Deneme belgesi\n- Örnek madde";
  await page.getByLabel("Dosya içeriği").fill(documentSource);
  await page.getByLabel("Dosya türü").selectOption("pdf");
  assert.equal(await page.getByLabel("Belge biçimlendirmesi").inputValue(),"plain");
  await page.getByLabel("Belge biçimlendirmesi").selectOption("structured");
  await page.route(base+"/api/artifacts",route=>{
    assert.deepEqual(route.request().postDataJSON(),{format:"pdf",text:documentSource,structured:true,typedSheet:false});
    return route.fulfill({contentType:"application/pdf",body:"%PDF-1.4\n"});
  });
  const documentDownload = page.waitForEvent("download");
  await page.getByRole("button",{name:"Dosya indir",exact:true}).click();
  assert.equal((await documentDownload).suggestedFilename(),"nexus-output.pdf");
  await page.unroute(base+"/api/artifacts");
  console.log("OK workspace offers structured document export without changing the plain default");

  await openFromWork("Code Lab aç");
  await page.getByLabel("Çalıştırma ortamı").selectOption("javascript");
  const jsCode = page.getByLabel("JavaScript kodu",{exact:true});
  const runCode = page.getByRole("button",{name:"Çalıştır",exact:true});
  const codeOutput = page.locator("pre[aria-live]");
  async function checkJavaScript(source, text) {
    await jsCode.fill(source);
    await runCode.click();
    try {
      await codeOutput.filter({hasText:text}).waitFor({timeout:10000});
    } catch (error) {
      const output=(await codeOutput.textContent())?.slice(0,200);
      throw Error(`Code Lab output did not match ${text}. Received ${JSON.stringify(output)}.`,{cause:error});
    }
  }
  await checkJavaScript('globalThis.fixture = 42; Promise.resolve(fixture).then(console.log)',/^42$/);
  await checkJavaScript('console.log(typeof fixture, typeof fetch, typeof document, typeof require, typeof indexedDB)',/^undefined undefined undefined undefined undefined$/);
  await checkJavaScript('const bytes = new ArrayBuffer(64 * 1024 * 1024); console.log(bytes.byteLength)',/Hata: JavaScript tamamlanamadı/);
  await checkJavaScript('console.log("ş".repeat(8200))',/^ş{8000}$/);
  await page.getByText("Çıktı sınırına ulaşıldı.",{exact:true}).waitFor();
  await checkJavaScript('while (true) {}',/JavaScript çalışma sınırı aşıldı/);
  await jsCode.fill('while (true) {}');
  await runCode.click();
  await page.getByRole("button",{name:"Durdur",exact:true}).click();
  await codeOutput.filter({hasText:"Çalıştırma durduruldu."}).waitFor();
  await checkJavaScript('console.log([3, 4].map(x => x * x).join(","))',/^9,16$/);
  await page.getByLabel("Çalıştırma ortamı").selectOption("numeric");
  assert.equal(await page.getByLabel("Sayısal kod",{exact:true}).inputValue(),"print(6*7)");
  console.log("OK separate JavaScript runtime, disabled host APIs, memory and time limits, bounded output and stop");

  await page.getByRole("button",{name:"Küçült",exact:true}).click();
  const workRequests=[];
  await page.route(base+"/api/chat",route=>{
    const body=route.request().postDataJSON();
    workRequests.push(body);
    if(workRequests.length===3)return route.fulfill({status:404,json:{error:"AI sağlayıcı hatası (404)."}});
    return route.fulfill({json:{model:body.excludeModel?"fixture/second":"fixture/first",reply:"**Bağımsız görüş "+workRequests.length+"**"}});
  });
  page.once("dialog",dialog=>dialog.accept());
  const workInput=page.locator(".composer-box textarea");
  await workInput.fill("NEXUS için iki farklı yapay zekâdan görüş al");
  await page.getByTitle("Gönder",{exact:true}).click();
  const run=page.getByRole("button",{name:"Çalışmayı başlat"});
  await run.waitFor();
  assert.equal(workRequests.length,0);
  await run.click();
  await page.getByRole("button",{name:"Kaldığın yerden devam et"}).waitFor();
  assert.equal(await page.locator(".nx-inline article strong").count(),2);
  assert.doesNotMatch(await page.locator(".nx-inline").innerText(),/\*\*/);
  await page.getByRole("button",{name:"Kaldığın yerden devam et"}).click();
  await page.getByRole("button",{name:"Düzenle ve indir"}).waitFor();
  assert.equal(workRequests.length,4);
  assert.equal(workRequests[2].model,"fixture/second");
  assert.equal(workRequests[3].model,"fixture/first");
  assert.equal(workRequests[1].excludeModel,"fixture/first");
  assert.doesNotMatch(workRequests[1].messages[0].content,/Bağımsız görüş 1/);
  assert.match(workRequests[2].messages[0].content,/Bağımsız görüş 2/);
  assert.equal(new URL(page.url()).searchParams.get("mode"),"work");
  await page.unroute(base+"/api/chat");
  // The research form sends just the reviewed subject. A failed synthesis
  // retains the sources and retry must not repeat the search.
  let searches=0,syntheses=0;
  await page.route(base+"/api/research",route=>{
    const body=route.request().postDataJSON();
    assert.equal(body.query,"NASA");
    assert.equal(body.scope,"web");
    assert.equal(body.depth,"deep");
    assert.equal(route.request().headers()["x-nexus-chat-account"],user.id);
    searches++;
    return route.fulfill({json:{asOf:"2026-12-20",sources:[{title:"NASA test source",text:"Test excerpt",lang:"web",url:"https://www.nasa.gov/",publishedAt:"2026-12-18"}]}});
  });
  await page.route(base+"/api/chat",route=>{
    assert.match(route.request().postDataJSON().messages[0].content,/Test excerpt/);
    if(++syntheses===1)return route.fulfill({status:503,json:{error:"Test retry"}});
    return route.fulfill({json:{reply:"Araştırma bulgusu [web 1]",model:"fixture/first"}});
  });
  page.once("dialog",dialog=>dialog.accept());
  await openFromWork("Derin araştırma aç");
  await page.getByLabel("Araştırma konusu").fill("NASA");
  assert.equal(await page.getByLabel("Araştırma konusu").inputValue(),"NASA");
  assert.equal(await page.getByLabel("Araştırma düzeyi").inputValue(),"deep");
  assert.equal(searches,0);
  await page.getByRole("button",{name:"Araştırmayı başlat"}).click();
  await panel.getByText("Test retry").waitFor();
  await panel.getByText("Test excerpt").waitFor();
  await page.getByRole("button",{name:"Kaldığın yerden devam et"}).click();
  await page.locator(".web-source-panel summary").waitFor();
  assert.equal(searches,1);
  assert.equal(syntheses,2);
  await page.locator(".web-source-panel summary").click();
  await page.getByRole("link",{name:/NASA test source/}).waitFor();
  await page.unroute(base+"/api/chat");
  await page.unroute(base+"/api/research");
  console.log("OK Work research, sources, retry and citation persistence");
  for(const endpoint of ["status","models","chat/turns"])await page.unroute(base+"/api/"+endpoint);
  await page.evaluate(()=>{sessionStorage.clear();localStorage.clear()});
  await page.goto("about:blank");
  console.log("OK in-chat Multi-AI uses two independent models and synthesizes results");
  // Work mode is restored from the query string after a document reload.
  await page.route(url=>url.origin===new URL(base).origin&&url.pathname==="/",route=>fulfillNonceDocument(route,home));
  const chats = ["visible", "archived"].map((id, index) => ({
    id, user_id:user.id, title:id, archived: Boolean(index), updated_at:new Date().toISOString(),
    messages:[{id,role:"user",content:"fixture-" + id,createdAt:1}],
  }));
  chats[0].messages.push({id:"math-fixture",role:"assistant",createdAt:2,content:"\\[\\frac{x^2+\\sqrt{9}}{2}\\]\n6CO₂ + 6H₂O \\xrightarrow{ışık, klorofil} C₆H₁₂O₆ + 6O₂\n\`\\xrightarrow{literal}\`"});
  chats.push({ ...chats[0], id:"foreign", user_id:"00000000-0000-4000-8000-000000000002", title:"foreign-chat-marker" });
  const deleteTarget = historyFixture(user.id);
  chats.push(deleteTarget);
  let releaseChatRead;
  const chatReadGate = new Promise(resolve => { releaseChatRead = resolve; });
  await page.route("**/rest/v1/nexus_chats*", async route => {
    const request = route.request();
    if (request.method() === "GET") {
      await chatReadGate;
      const query = new URL(request.url()).searchParams;
      assert.equal(query.get("user_id"),"eq."+user.id);
      // The real paginated PostgREST query filters the account and orders by ID.
      // Keep the foreign fixture for the separate incremental refresh defense.
      const rows = query.get("order") === "id.asc"
        ? chats.filter(chat=>chat.user_id===user.id).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)
        : chats;
      const requested=query.get("id");
      const filtered=requested?.startsWith("in.(")?rows.filter(row=>requested.slice(4,-1).split(",").includes(row.id)):rows;
      return route.fulfill({ json: query.get("select")==="id,user_id,updated_at"?filtered.map(({id,user_id,updated_at})=>({id,user_id,updated_at})):filtered });
    }
    if (["POST","PATCH"].includes(request.method())) {
      const {id,updated_at}=request.postDataJSON();
      return route.fulfill({json:[{id,updated_at}]});
    }
    return route.fulfill({ json: [] });
  });
  await page.route(base + "/api/status", route => route.fulfill({json:{model:"auto",provider:"OPENROUTER",configured:true,accountId:user.id,plan:"pro",premiumEnabled:false}}));
  // Model picker now renders the verified API catalog, not hard-coded featured entries.
  await page.route(base + "/api/models", route => route.fulfill({json:{models:[
    {id:"fixture/flash:free",name:"Fixture Flash",free:true,available:true},
    {id:"openai/gpt-6.2-astra",name:"GPT-6.2 Astra",free:false,available:false},
    {id:"anthropic/claude-haiku-5.5",name:"Claude Haiku 5.5",free:false,available:false},
    {id:"anthropic/claude-opus-5.5",name:"Claude Opus 5.5",free:false,available:false}
  ],total:4}}));
  const durable=createDurableBrowserFixture(user.id,chats);
  let outageReads=0,turnWrites=0;
  await page.route(url=>url.origin===new URL(base).origin&&url.pathname==="/api/chat/turns",async route=>{
    if(route.request().method()==="GET"){
      if(++outageReads<=4)return route.fulfill({status:503,json:{}});
      return route.fulfill({json:durable.read()});
    }
    turnWrites++;
    if(route.request().method()==="POST")return route.fulfill({status:202,json:await durable.start(route.request().postDataJSON())});
    throw Error("Unexpected durable fixture method");
  });
  let releaseStatus;
  const statusGate=new Promise(resolve=>{releaseStatus=resolve});
  await page.unroute(base + "/api/status");
  await page.route(base + "/api/status",async route=>{
    await statusGate;
    await route.fulfill({json:{model:"auto",provider:"OPENROUTER",configured:true,accountId:user.id,plan:"pro",premiumEnabled:false}});
  });
  const initialRequests = Promise.all(["/rest/v1/nexus_projects", "/rest/v1/nexus_user_settings", "/api/status", "/api/models"].map(path =>
    page.waitForRequest(request => request.method() === "GET" && new URL(request.url()).pathname === path, { timeout: 10000 })));
  try {
    await Promise.all([page.goto(base + "/"), initialRequests]);
    await page.locator(".nexus-splash img").waitFor({state:"visible"});
    await page.getByText(JSON.parse(await readFile("package.json","utf8")).version,{exact:true}).waitFor();
    assert.equal(await page.locator(".nexus-splash img").getAttribute("src"),"/icon.svg");
    console.log("OK branded loading state and parallel initial account reads");
  } finally { releaseChatRead(); releaseStatus(); }
  await page.getByText("fixture-visible", {exact:true}).waitFor();
  assert.equal(await page.getByText("foreign-chat-marker", {exact:true}).count(), 0);
  const reconnect=page.getByRole("button",{name:"Yeniden bağlan",exact:true});
  await reconnect.waitFor({timeout:15000});
  assert.equal(outageReads,4);
  const draftBox=page.locator(".composer-box textarea");
  await draftBox.fill("Kesintide yazılan taslak");
  const reconnected=page.waitForResponse(response=>response.url()===base+"/api/chat/turns"&&response.ok());
  await reconnect.click();
  await reconnected;
  assert.equal(await draftBox.inputValue(),"Kesintide yazılan taslak");
  assert.equal(turnWrites,0);
  await draftBox.fill("");
  console.log("OK bounded status reads, manual reconnect, preserved draft and no resubmission");
  const math=page.locator(".rich-text math");
  await math.waitFor();
  assert.equal(await math.locator("mfrac").count(),1);
  assert.equal(await math.locator("msqrt").count(),1);
  assert.equal(await math.locator("msup").count(),1);
  assert.equal(await math.evaluate(el=>el.namespaceURI),"http://www.w3.org/1998/Math/MathML");
  await page.getByText("6CO₂ + 6H₂O → (ışık, klorofil) C₆H₁₂O₆ + 6O₂",{exact:true}).waitFor();
  assert.equal(await page.locator(".inline-code").filter({hasText:"\\xrightarrow{literal}"}).count(),1);
  console.log("OK structured MathML, chemical arrow, preserved literal code");
  const areaSwitch=page.getByRole("group",{name:"Çalışma alanı seçimi"});
  assert.equal(await page.getByRole("button",{name:"Derin düşünme"}).count(),0);
  await areaSwitch.getByRole("button",{name:"Çalışma",exact:true}).click();
  const deep = page.getByRole("button", { name: "Derin düşünme" });
  await deep.click();
  assert.equal(await deep.getAttribute("aria-pressed"), "true");
  await deep.click();
  assert.equal(await page.getByRole("button",{name:/Dosya ekle/}).count(),1);
  await areaSwitch.getByRole("button",{name:"Sohbet",exact:true}).click();
  await page.getByText("fixture-visible",{exact:true}).waitFor();
  assert.equal(await page.getByRole("button",{name:/Dosya ekle/}).count(),0);
  // Research is now selected by the submitted message, not a modal in chat.
  assert.equal(await page.getByRole("button",{name:"Araştırma",exact:true}).count(),0);
  assert.equal(await page.getByRole("button",{name:"Web ara",exact:true}).count(),0);
  const modelPicker = page.getByRole("button", { name: /^Model seç:/ });
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 740 });
    await modelPicker.click();
    const search = page.getByRole("textbox", { name: "Model ara" });
    await search.waitFor();
    const bounds = await page.locator("#nexus-model-picker").boundingBox();
    assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= width);
    const options = page.locator(".model-option");
    assert.match(await options.nth(0).innerText(), /NEXUS Auto/);
    assert.match(await options.nth(1).innerText(), /Fixture Flash/);
    assert.equal(await page.getByRole("button", {name:/GPT-6.2 Astra/}).isDisabled(), true);
    assert.equal(await page.getByRole("button", {name:/Fixture Flash/}).isEnabled(), true);
    assert.equal(await options.count(),5);
    const haiku = page.getByRole("button", {name:/Claude Haiku 5.5/});
    assert.equal(await haiku.isDisabled(), true);
    assert.equal(await haiku.locator("img").getAttribute("src"), "/model-brands/claude-color.svg");
    const filters=page.locator(".model-popover-filters");
    assert.ok(await filters.evaluate(el=>el.scrollWidth<=el.clientWidth+2));
    await search.fill("FLASH fixture");
    assert.equal(await page.getByRole("button",{name:/Fixture Flash/}).count(),1);
    await page.locator(".model-picker-count").getByText("1 model",{exact:true}).waitFor();
    await search.fill("opus");
    assert.equal(await haiku.count(), 0);
    assert.equal(await page.getByRole("button", {name:/Claude Opus 5.5/}).count(), 1);
    await search.clear();
    await search.press("Escape");
    assert.equal(await modelPicker.getAttribute("aria-expanded"), "false");
    assert.equal(await modelPicker.evaluate(element => element === document.activeElement), true);
  }
  await page.setViewportSize({ width: 1280, height: 740 });
  assert.equal(await page.getByTitle("Görsel üretim modunu aç/kapat").count(),0);
  assert.ok(await page.locator('input[type="file"]').count()>0);
  console.log("OK image generation UI removed; file input retained");
  await checkHistorySearch(page, chats[0]);
  await checkChatDeletion(page, deleteTarget, chats[0]);
  chats.splice(chats.indexOf(deleteTarget), 1);
  page.once("dialog", dialog => dialog.accept());
  await page.getByTitle("Sil", {exact:true}).click();
  await page.getByText("fixture-visible", {exact:true}).waitFor({state:"detached"});
  assert.equal(await page.getByText("fixture-archived",{exact:true}).count(),0);
  await page.locator(".chat-select").filter({hasText:"Yeni sohbet"}).waitFor();
  await page.getByRole("heading",{name:"Sohbet edelim.",exact:true}).waitFor();
  await page.locator(".nexus-welcome-logo img").waitFor({state:"visible"});
  assert.equal(await page.getByRole("button",{name:/Görsel üret/}).count(),0);
  assert.equal(await page.locator(".prompt-grid button").count(),3);
  await page.getByRole("button",{name:/Birlikte düşünelim/}).click();
  assert.match(await page.locator(".composer-box textarea").inputValue(),/fikri seninle tartışmak/);
  await page.locator(".composer-box textarea").fill("");
  await areaSwitch.getByRole("button",{name:"Çalışma",exact:true}).click();
  await page.getByRole("heading",{name:"Öğren. Araştır. Üret.",exact:true}).waitFor();
  assert.equal(await page.locator(".prompt-grid button").count(),3);
  await page.getByRole("button",{name:"İki modele sor"}).click();
  assert.match(await page.locator(".composer-box textarea").inputValue(),/iki farklı yapay zekâ/);
  await page.locator(".composer-box textarea").fill("");
  assert.equal(await page.locator(".sidebar .work-tool-list").count(),0);
  await areaSwitch.getByRole("button",{name:"Sohbet",exact:true}).click();
  await page.getByRole("heading",{name:"Sohbet edelim.",exact:true}).waitFor();
  assert.equal(await page.locator(".nexus-rail").count(),0);
  assert.ok(await page.locator(".sidebar a[href=\x27/help\x27]").count()>0);
  for(const [width,height] of [[1366,620],[1280,740],[1536,864]]){
    await page.setViewportSize({width,height});
    const fits=await page.evaluate(()=>{
      const home=document.querySelector(".brand-home");
      const inside=(parent,child)=>{const a=parent.getBoundingClientRect(),b=child.getBoundingClientRect();return b.top>=a.top-2&&b.bottom<=a.bottom+2;};
      if(!home||document.querySelector(".nexus-rail"))return false;
      const heading=home.querySelector(".welcome-panel"),composer=home.querySelector(".composer-zone"),start=home.querySelector(".welcome-panel .prompt-grid");
      return getComputedStyle(home).overflowY==="hidden"
        &&home.scrollHeight<=home.clientHeight+2
        &&heading&&composer&&start&&inside(home,heading)&&inside(home,composer)&&inside(home,start);
    });
    assert.ok(fits,"Desktop welcome must fit "+width+"x"+height);
  }
  console.log("OK fixed desktop welcome at laptop and desktop sizes");
  const mobile=page.getByRole("navigation",{name:"Mobil navigasyon"});
  for(const width of [1280,390,320]){
    await page.setViewportSize({width,height:740});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
    if(width>820){assert.equal(await mobile.isVisible(),false);continue;}
    await mobile.waitFor({state:"visible"});
    const tabs=await mobile.boundingBox(), composer=await page.locator(".composer-zone").boundingBox();
    assert.ok(tabs && composer && tabs.y+tabs.height<=742 && composer.y+composer.height<=tabs.y+2 && composer.y>=0);
    const input=page.getByRole("textbox",{name:"NEXUS mesaj alanı"});
    await input.waitFor({state:"visible"});
    const send=await page.getByTitle("Gönder",{exact:true}).boundingBox();
    assert.ok(send&&send.x>=0&&send.x+send.width<=width+1,"send control fits narrow viewport");
  }
  await mobile.getByRole("button",{name:"Sohbetler",exact:true}).click();
  await page.locator(".sidebar.mobile-open").waitFor({state:"visible"});
  await page.locator(".mobile-scrim").click({position:{x:315,y:200}});
  await page.locator(".sidebar.mobile-open").waitFor({state:"detached"});
  assert.equal(await mobile.getByRole("button",{name:"Yeni sohbet",exact:true}).isEnabled(),true);
  assert.equal(await mobile.getByRole("link",{name:"Çalışma",exact:true}).getAttribute("href"),"/workspace");
  await mobile.getByRole("button",{name:"Hesabım",exact:true}).click();
  await page.getByRole("heading",{name:"Hesap ve veri",exact:true}).waitFor();
  await page.getByRole("button",{name:"Ayarları kapat",exact:true}).click();
  await page.setViewportSize({width:1280,height:740});
  assert.equal(await mobile.isVisible(),false);
  console.log("OK warm welcome, dedicated mobile tabs, drawer, account, and composer bounds");
  const beforeSpendingTurn=durable.starts;
  let unexpectedSpendPromptDispatch=0;
  await page.route(base+"/api/chat",route=>{unexpectedSpendPromptDispatch++;return route.fulfill({json:{reply:"unexpected"}});});
  await page.locator(".composer-box textarea").fill("Harcama tercihi taslağı");
  await page.getByTitle("Gönder",{exact:true}).click();
  const spending=page.getByRole("dialog",{name:"Sohbet harcama sınırı"});
  await spending.waitFor({state:"visible"});
  await page.keyboard.press("Escape");
  assert.equal(await spending.isVisible(),true);
  await page.mouse.click(1,1);
  assert.equal(await spending.isVisible(),true);
  await page.setViewportSize({width:320,height:568});
  assert.ok(await spending.evaluate(el=>el.scrollWidth<=el.clientWidth+2));
  await spending.getByRole("button",{name:"0,40 dolar sınırını koru",exact:true}).click();
  await spending.waitFor({state:"hidden"});
  assert.equal(await page.locator(".composer-box textarea").inputValue(),"Harcama tercihi taslağı");
  assert.equal(unexpectedSpendPromptDispatch,0);
  assert.equal(durable.starts,beforeSpendingTurn);
  await page.waitForFunction(id=>JSON.parse(localStorage.getItem("nexus_prefs_v3_"+id)||"{}").chatSpendingPreference==="capped",user.id);
  await page.locator(".composer-box textarea").fill("");
  await page.setViewportSize({width:1280,height:740});
  await page.unroute(base+"/api/chat");
  console.log("OK one-time spending preference, no dismissal without choice, draft retained and zero dispatch");
  await page.evaluate(() => {
    window.SpeechRecognition=class {
      start(){ window.testRecognizer=this;this.onstart?.(); }
      stop(){ this.onend?.(); }
      abort(){ this.onend?.(); }
    };
  });
  await page.getByTitle("Sesle yaz",{exact:true}).click();
  await page.evaluate(()=>window.testRecognizer.onresult({results:[[{transcript:"Merhaba"}],[{transcript:"Nexus"}]]}));
  await page.waitForFunction(() => document.querySelector(".composer-box textarea")?.value === "Merhaba Nexus", undefined, {timeout:5000});
  await page.evaluate(()=>{window.staleDictationResult=window.testRecognizer.onresult;});
  await page.getByTitle("Kaydı durdur",{exact:true}).click();
  await page.evaluate(()=>window.staleDictationResult({results:[[{transcript:"Eski kayıt"}]]}));
  assert.equal(await page.locator(".composer-box textarea").inputValue(),"Merhaba Nexus");
  await page.getByTitle("Sesle yaz",{exact:true}).click();
  await page.getByTitle("Kaydı durdur",{exact:true}).waitFor();
  await page.evaluate(()=>window.testRecognizer.onerror({error:"not-allowed"}));
  await page.getByText(/Mikrofon veya konuşma tanıma izni verilmedi/).waitFor();
  await page.getByTitle("Sesle yaz",{exact:true}).click();
  await page.getByTitle("Kaydı durdur",{exact:true}).waitFor();
  await page.evaluate(()=>{window.staleDictationResult=window.testRecognizer.onresult;});
  await page.getByTitle("NEXUS Live — Tam ekran eller serbest sesli sohbet").click();
  await page.evaluate(()=>window.staleDictationResult({results:[[{transcript:"Eski kayıt"}]]}));
  assert.equal(await page.locator(".composer-box textarea").inputValue(),"Merhaba Nexus");
  console.log("OK dictation stale events, permission failure, restart and transition to Live");
  await page.getByRole("button",{name:"Mikrofonu aç",exact:true}).click();
  await page.getByText("Dinliyor…",{exact:true}).waitFor();
  await page.evaluate(()=>window.testRecognizer.onerror({error:"not-allowed"}));
  await page.getByText(/Mikrofon veya konuşma tanıma izni verilmedi/).waitFor();
  const voice = page.locator(".live-voice-overlay");
  // The Live screen uses the same theme tokens as the ordinary application.
  const originalViewport=page.viewportSize();
  const originalTheme=await page.evaluate(()=>document.documentElement.getAttribute("data-theme"));
  try{
    for(const theme of ["dark","light"]){
      await page.evaluate(theme=>document.documentElement.setAttribute("data-theme",theme),theme);
      await page.setViewportSize({width:320,height:568});
      const dimensions=await voice.evaluate(el=>{
        const style=getComputedStyle(el);
        const controls=Array.from(el.querySelectorAll(".live-voice-controls button"));
        return {scroll:el.scrollWidth,width:el.clientWidth,color:style.color,themeColor:style.getPropertyValue("--text").trim(),touch:controls.every(button=>button.getBoundingClientRect().height>=44)};
      });
      assert.ok(dimensions.scroll<=dimensions.width+2,"Live narrow-screen horizontal overflow");
      assert.equal(dimensions.color,await page.evaluate(()=>{const probe=document.createElement("span");probe.style.color="var(--text)";document.body.append(probe);const color=getComputedStyle(probe).color;probe.remove();return color;}));
      assert.ok(dimensions.touch,"Live touch targets");
      await voice.getByRole("button",{name:"Bitir",exact:true}).scrollIntoViewIfNeeded();
      assert.equal(await voice.getByRole("button",{name:"Bitir",exact:true}).isVisible(),true);
    }
  }finally{
    await page.evaluate(theme=>{if(theme===null)document.documentElement.removeAttribute("data-theme");else document.documentElement.setAttribute("data-theme",theme);},originalTheme);
    if(originalViewport)await page.setViewportSize(originalViewport);
  }
  console.log("OK Live branded dark/light layout and 320px touch controls");
  let voiceRequests = 0;
  let releaseSlowVoice;
  const slowVoice = new Promise(resolve => { releaseSlowVoice = resolve; });
  await page.route(base+"/api/chat",async route=>{
    const request=route.request().postDataJSON();
    const transcript=request.messages.at(-1).content;
    voiceRequests++;
    assert.equal(request.preferences.liveVoice,true);
    assert.equal(request.preferences.voiceLanguage,"en-US");
    if(transcript==="Second voice turn"){
      await slowVoice;
      return route.fulfill({json:{reply:"Stale voice response"}}).catch(()=>{});
    }
    assert.equal(transcript,"First complete phrase");
    return route.fulfill({json:{model:"fixture/flash:free",reply:"<think>hidden voice marker</think>## Hello\n**Read** [the guide](https://example.invalid/guide)."}});
  });
  await page.evaluate(()=>{
    window.testUtterances=[];
    window.SpeechSynthesisUtterance=class {
      constructor(text){this.text=text;}
    };
    Object.defineProperty(window,"speechSynthesis",{configurable:true,value:{
      cancel(){},
      getVoices(){return [
        {name:"Remote English",lang:"en-US",voiceURI:"remote-en",localService:false},
        {name:"Local English",lang:"en-US",voiceURI:"local-en",localService:true},
        {name:"Local English alternate",lang:"en-GB",voiceURI:"alternate-en",localService:true},
        {name:"Local Turkish",lang:"tr-TR",voiceURI:"local-tr",localService:true},
      ];},
      speak(utterance){window.testUtterances.push(utterance);},
    }});
  });
  await voice.getByLabel("Konuşma dili").selectOption("en-US");
  const voicePicker=voice.getByLabel("Ses seçimi");
  assert.deepEqual(await voicePicker.locator("option").allTextContents(),["Otomatik","Local English","Local English alternate"]);
  await voicePicker.selectOption("alternate-en");
  await voice.getByLabel("Konuşma duraklaması").selectOption("1600");
  const enableMic=voice.getByRole("button",{name:"Mikrofonu aç",exact:true});
  const sendVoice=voice.getByRole("button",{name:"Konuşmayı gönder",exact:true});
  const interruptVoice=voice.getByRole("button",{name:"Yanıtı kes",exact:true});
  await enableMic.click();
  await page.evaluate(()=>window.testRecognizer.onresult({results:[{isFinal:false,0:{transcript:"Interim only"}}]}));
  await voice.getByText("“Interim only”",{exact:true}).waitFor();
  await sendVoice.click();
  await voice.getByText(/Konuşma metni kesinleşmedi/).waitFor();
  assert.equal(voiceRequests,0);
  await enableMic.click();
  assert.equal(await page.evaluate(()=>window.testRecognizer.lang),"en-US");
  await page.evaluate(()=>window.testRecognizer.onresult({results:[
    {isFinal:true,0:{transcript:"First complete phrase"}}, {isFinal:false,0:{transcript:"Unconfirmed suffix"}},
  ]}));
  await sendVoice.click();
  await voice.getByText("Hello Read the guide.",{exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.testUtterances.map(item=>[item.text,item.lang,item.voice?.name])),[
    ["Hello Read the guide.","en-US","Local English alternate"],
  ]);
  // Late TTS failure after the response is complete must not leave Live thinking.
  await page.evaluate(()=>window.testUtterances[0].onerror?.());
  await voice.getByText("Mikrofon sessize alındı",{exact:true}).waitFor();
  await voice.getByText(/Seslendirme tamamlanamadı/).waitFor();
  await voice.getByRole("button",{name:"Yanıtı seslendir",exact:true}).click();
  await voice.getByText("NEXUS konuşuyor…",{exact:true}).waitFor();
  await interruptVoice.click();
  await voice.getByText("Dinliyor…",{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>{
    const current=window.testRecognizer;
    window.testUtterances.at(-1).onend?.();
    return current===window.testRecognizer;
  }),true);
  await page.evaluate(()=>window.testRecognizer.onresult({results:[{isFinal:true,0:{transcript:"Second voice turn"}}]}));
  const stoppedVoiceRequest=page.waitForEvent("requestfailed",{predicate:request=>request.url()===base+"/api/chat",timeout:10000});
  try{
    // Final-only speech automatically sends without tapping the send control.
    await voice.getByText("NEXUS düşünüyor…",{exact:true}).waitFor();
    await interruptVoice.click();
    await stoppedVoiceRequest;
    await voice.getByText("Dinliyor…",{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>window.testUtterances.length),2);
  }finally{releaseSlowVoice();}
  await page.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
  await voice.getByText("Mikrofon sessize alındı",{exact:true}).waitFor();
  await voice.getByText(/Uygulama arka plana geçti/).waitFor();
  await page.getByTitle("Canlı sohbeti bitir").click();
  assert.equal(await page.locator(".composer-box textarea").inputValue(),"Merhaba Nexus");
  console.log("OK browser voice permission, finalized transcripts, locale, local voice and turn cancellation");
  // Explicit research wording reaches the durable turn route; returned evidence
  // must survive a server-owned checkpoint and read-only reconnect.
  await page.unroute(base+"/api/chat");
  const beforeResearchTurn=durable.starts;
  const beforeResearchReads=durable.reads;
  durable.replyWith(request=>{
    assert.equal(request.preferences.webSearch,false);
    assert.match(request.messages.at(-1).content,/İnternette NASA hakkında araştırma yap/);
    return Response.json({model:"fixture/flash:free",reply:"Araştırma yanıtı [1]",webSources:[{title:"NASA örnek kaynağı",url:"https://www.nasa.gov/news",coverage:"Resmî kaynak"}]});
  });
  assert.equal(await page.getByRole("button",{name:"Web ara",exact:true}).count(),0);
  await page.locator(".composer-box textarea").fill("İnternette NASA hakkında araştırma yap");
  await page.getByTitle("Gönder",{exact:true}).click();
  await page.getByText("Araştırma yanıtı",{exact:true}).waitFor();
  assert.equal(durable.starts,beforeResearchTurn+1);
  assert.ok(durable.reads>beforeResearchReads,"Durable response must use the read-only checkpoint endpoint");
  const sourceLink=page.getByRole("link",{name:/NASA örnek kaynağı/});
  const sourcePanel=page.locator(".web-source-panel").last();
  const sourceSummary=sourcePanel.locator("summary");
  const answer=page.getByText("Araştırma yanıtı",{exact:true});
  await sourceSummary.waitFor();
  assert.equal(await sourcePanel.getAttribute("open"),null);
  assert.equal(await sourcePanel.locator("a").first().isVisible(),false);
  assert.equal(await answer.isVisible(),true);
  assert.equal(await page.getByText("Araştırma yanıtı [1]",{exact:true}).count(),0);
  const verticalGap=await sourceSummary.evaluate(summary=>{
    const message=summary.parentElement?.previousElementSibling;
    if (!message?.classList.contains("message-content")) throw Error("Source panel must follow its answer");
    return summary.getBoundingClientRect().top - message.getBoundingClientRect().bottom;
  });
  assert.ok(verticalGap>=-1,`Source panel overlaps its answer by ${-verticalGap}px`);
  for(const width of [1280,320]){
    await page.setViewportSize({width,height:740});
    await sourceSummary.click();
    await sourceLink.waitFor();
    assert.equal(await sourceLink.getAttribute("href"),"https://www.nasa.gov/news");
    assert.equal(await answer.isVisible(),true);
    await sourceSummary.click();
    assert.equal(await sourcePanel.locator("a").first().isVisible(),false);
  }
  await page.setViewportSize({width:1280,height:740});
  durable.replyWith(request=>{
    assert.equal(request.preferences.webSearch,false);
    assert.equal(request.preferences.skipResponseCache,true);
    assert.equal(request.messages.at(-2).role,"assistant");
    assert.match(request.messages.at(-1).content,/adım adım genişlet/);
    return Response.json({model:"fixture/flash:free",reply:"Ayrıntılı araştırma açıklaması"});
  });
  await page.getByRole("button",{name:"Daha detaylı",exact:true}).click();
  await page.getByText("Ayrıntılı araştırma açıklaması",{exact:true}).waitFor();
  assert.equal(await page.getByRole("button",{name:"Web ara",exact:true}).count(),0);
  console.log("OK automatic web request and source links");
  await checkCitationReview(page,durable);

  // Feed real NEXUS SSE wire frames through the production response parser
  // before exposing the resulting durable checkpoint to the browser.
  durable.replyWith(request=>{
    assert.equal(request.stream,true);
    const frames=[
      {type:"reasoning",text:"Örnek düşünme"},
      {type:"content",text:"İstanbul "},
      {type:"content",text:"akış testi başarılı."},
      {type:"web_sources",sources:[{title:"Akış kaynak örneği",url:"https://example.com/test"}]},
      {type:"usage",usage:{model:"fixture/flash:free",promptTokens:22,completionTokens:8,estimated:false,costMicrousd:0,stageMs:{research:450,providerFirstContent:800},knowledge:{mode:"hybrid",vectorStatus:"used",scanned:4,selected:2,lexicalMatches:2,vectorMatches:1,selectedVectors:1,rpcRows:2,rejectedScope:0,rejectedVersion:0,rejectedInvalid:0,rejectedLowScore:1,rawBestSimilarity:0.87,vectorThreshold:0.45,indexedBefore:3,indexWritten:1,bestSimilarity:0.87,lexicalMs:4,embeddingMs:320,vectorQueryMs:85}}}
    ];
    return new Response(frames.map(f=>"data: "+JSON.stringify(f)+"\r\n\r\n").join("")+"data: [DONE]",{headers:{"Content-Type":"text/event-stream; charset=utf-8"}});
  });
  await page.locator(".composer-box textarea").fill("Akış denetimi");
  await page.getByTitle("Gönder",{exact:true}).click();
  await page.getByText("İstanbul akış testi başarılı.",{exact:true}).waitFor();
  const streamRow=page.locator(".message-row.assistant").last();
  const metricsPanel=streamRow.locator("details").filter({has:page.locator("summary",{hasText:"Yanıt istatistikleri"})});
  await metricsPanel.locator("summary").click();
  await streamRow.getByText("Sağlayıcı tokenleri: 22 giriş · 8 çıkış",{exact:true}).waitFor();
  await streamRow.getByText("fixture/flash:free",{exact:true}).waitFor();
  await metricsPanel.getByText("Web araştırması (kota dahil): 0.450 sn",{exact:true}).waitFor();
  await metricsPanel.getByText("Sağlayıcı ilk görünür metin: 0.800 sn",{exact:true}).waitFor();
  await metricsPanel.getByText("Knowledge Engine 4.0",{exact:true}).waitFor();
  await metricsPanel.getByText("Arama modu: Hybrid (kelime + vektör)",{exact:true}).waitFor();
  await metricsPanel.getByText("Vektör motoru: Yanıt bağlamında kullanıldı",{exact:true}).waitFor();
  await metricsPanel.getByText("Embedding: 320 ms",{exact:true}).waitFor();
  await metricsPanel.getByText("Ham RPC sonucu: 2",{exact:true}).waitFor();
  await metricsPanel.getByText("Filtre öncesi en yüksek benzerlik: 0.8700",{exact:true}).waitFor();
  await metricsPanel.getByText("Düşük benzerlik nedeniyle elenen: 1",{exact:true}).waitFor();
  await metricsPanel.getByText("Önceden indekslenmiş güncel parça: 3",{exact:true}).waitFor();
  const streamSources=streamRow.locator("details").filter({has:page.locator("summary",{hasText:"Web kaynakları"})});
  await streamSources.locator("summary").click();
  assert.equal(await streamRow.getByRole("link",{name:/Akış kaynak örneği/}).getAttribute("href"),"https://example.com/test");
  durable.replyWith(null);
  console.log("OK durable SSE-derived checkpoint, UTF-8 content, sources and usage metrics");

  // Keep a server-owned turn running across a real document reload.
  // Only the synthetic completion is held; the browser must reconnect via GET.
  const beforeReloadStarts=durable.starts;
  const beforeReloadReads=durable.reads;
  durable.holdCompletion();
  durable.replyWith(request=>{
    assert.equal(request.messages.at(-1).content,"Yenileme kurtarma denetimi");
    return Response.json({model:"fixture/flash:free",reply:"Yenileme sonrası aynı yanıt"});
  });
  try{
    await page.locator(".composer-box textarea").fill("Yenileme kurtarma denetimi");
    const accepted=page.waitForResponse(response=>response.url()===base+"/api/chat/turns"&&response.request().method()==="POST");
    await page.getByTitle("Gönder",{exact:true}).click();
    const acceptedResponse=await accepted;
    assert.equal(acceptedResponse.status(),202);
    const original=await acceptedResponse.json();
    assert.equal(original.job.status,"running");
    assert.equal(durable.starts,beforeReloadStarts+1);
    const resumed=page.waitForResponse(response=>new URL(response.url()).pathname==="/api/chat/turns"&&response.request().method()==="GET");
    await page.reload();
    const snapshot=await (await resumed).json();
    assert.equal(snapshot.job.id,original.job.id);
    assert.equal(snapshot.job.status,"running");
    await page.getByText("Devam eden yanıt yeniden bağlandı.",{exact:true}).waitFor();
    durable.releaseCompletion();
    await page.getByText("Yenileme sonrası aynı yanıt",{exact:true}).waitFor();
    assert.equal(durable.starts,beforeReloadStarts+1);
    assert.ok(durable.reads>beforeReloadReads);
    assert.equal(await page.getByText("Yenileme kurtarma denetimi",{exact:true}).count(),1);
  }finally{durable.releaseCompletion();durable.replyWith(null);}
  console.log("OK document reload reconnects to the same durable turn without a second POST");


  console.log("OK deleting the last visible chat opens a fresh conversation");
  const account = page.getByRole("button",{name:"Hesap menüsü",exact:true});
  const accountMenu = page.getByRole("navigation",{name:"Hesap seçenekleri"});
  const sidebarWorkspace=page.locator(".sidebar").getByRole("link",{name:"Çalışma moduna geç",exact:true});
  assert.equal(await sidebarWorkspace.getAttribute("href"),"/workspace");
  assert.equal(await page.locator(".project-tools").getByText("Kontrol paneli").count(),0);
  await account.click();
  await accountMenu.waitFor();
  assert.equal(await account.getAttribute("aria-expanded"),"true");
  assert.equal(await accountMenu.getByRole("link",{name:"Kontrol paneli"}).getAttribute("href"),"/dashboard");
  assert.equal(await accountMenu.getByRole("link",{name:"Krediler"}).getAttribute("href"),"/dashboard?section=credits");
  await page.keyboard.press("Escape");
  assert.equal(await account.getAttribute("aria-expanded"),"false");
  assert.equal(await account.evaluate(element=>element===document.activeElement),true);
  await account.click();
  await accountMenu.getByRole("button",{name:"Ayarlar",exact:true}).click();
  const settings = page.getByRole("dialog", {name:"Ayarlar"});
  await settings.getByRole("heading",{name:"Genel tercihler"}).waitFor();
  assert.equal(await settings.locator(".settings-card").count(),6);
  await settings.getByRole("group",{name:"Arayüz dili"}).getByRole("button",{name:"English",exact:true}).waitFor();
  await page.setViewportSize({width:320,height:740});
  const settingsBounds=await settings.boundingBox();
  assert.ok(settingsBounds && settingsBounds.x>=0 && settingsBounds.x+settingsBounds.width<=320);
  await settings.getByRole("button",{name:"Lavanta",exact:true}).click();
  await settings.getByRole("button",{name:"Kompakt",exact:true}).click();
  await settings.getByLabel("Animasyonları azalt").check();
  const appShell=page.locator(".nexus-app");
  assert.equal(await appShell.getAttribute("data-accent"),"lavender");
  assert.equal(await appShell.getAttribute("data-density"),"compact");
  assert.equal(await appShell.getAttribute("data-motion"),"reduced");
  assert.equal(await settings.getByRole("button",{name:"Lavanta",exact:true}).getAttribute("aria-pressed"),"true");
  await settings.getByRole("button",{name:"Varsayılan",exact:true}).click();
  await settings.getByRole("button",{name:"Rahat",exact:true}).click();
  await settings.getByLabel("Animasyonları azalt").uncheck();
  assert.equal(await appShell.getAttribute("data-accent"),"default");
  assert.equal(await appShell.getAttribute("data-density"),"comfortable");
  assert.equal(await appShell.getAttribute("data-motion"),"system");
  await settings.getByRole("button",{name:"Hafıza",exact:true}).click();
  await settings.getByRole("heading",{name:"Hafıza ve kişiselleştirme"}).waitFor();
  await settings.getByRole("button",{name:"Genel",exact:true}).click();
  await page.setViewportSize({width:1280,height:740});
  console.log("OK one-click account navigation and responsive redesigned settings");
  await settings.getByLabel("Web erişimine izin ver").waitFor();
  const replies=settings.locator("summary").filter({hasText:"Yanıtlar ve ses"});
  const length=settings.getByRole("group",{name:"Yanıt uzunluğu"});
  assert.equal(await length.isVisible(),false);
  await replies.focus();
  await page.keyboard.press("Enter");
  await length.waitFor();
  await page.keyboard.press("Enter");
  assert.equal(await length.isVisible(),false);
  await settings.getByRole("button",{name:"Sistem",exact:true}).click();
  await settings.locator("summary").filter({hasText:"Altyapı durumları"}).click();
  const infrastructure=settings.getByRole("group",{name:"Altyapı durumları"});
  await infrastructure.getByText("Karar motoru",{exact:true}).waitFor();
  assert.equal(await infrastructure.locator("input, select, button").count(),0);
  await infrastructure.getByText("Model yönlendirme",{exact:true}).waitFor();
  await settings.getByRole("button",{name:"Genel",exact:true}).click();
  await settings.getByLabel("Web erişimine izin ver").waitFor();
  await settings.getByRole("button", {name:/^Hafıza/}).click();
  await settings.getByRole("button", {name:/^Manuel/}).click();
  assert.equal(await settings.getByRole("button", {name:/^Manuel/}).getAttribute("aria-pressed"), "true");
  await settings.getByLabel("Yeni kayıt").fill("Kısa yanıtları tercih ederim.");
  await settings.getByRole("button", {name:"Ekle",exact:true}).click();
  await settings.getByText("Kısa yanıtları tercih ederim.", {exact:true}).waitFor();
  await settings.getByRole("button", {name:"Düzenle",exact:true}).click();
  await settings.getByRole("textbox", {name:"Kayıt metni"}).fill("Örneklerle açıkla.");
  await settings.getByRole("button", {name:"Kaydet",exact:true}).click();
  await settings.getByText("Örneklerle açıkla.", {exact:true}).waitFor();
  await settings.getByRole("button", {name:"Sil",exact:true}).click();
  await settings.getByText("Henüz onaylı kayıt yok.").waitFor();
  await settings.getByRole("button", {name:/Öneriler \(0\)/}).click();
  await settings.getByText("Onay bekleyen öneri yok.").waitFor();
  console.log("OK accessible memory modes, add, edit, remove and suggestion filter");
  // Fixture-only cloud endpoint; no real account, provider, or stored user data is touched.
  let cloudMemory={revision:1,records:[{id:"pending",text:"Deneme projesi",category:"Proje",approved:false,createdAt:1}]};
  await page.route(base+"/api/memory",route=>{
    const req=route.request();
    assert.equal(req.headers()["x-nexus-memory-account"],user.id);
    if(req.method()==="GET")return route.fulfill({json:cloudMemory});
    const payload=req.postDataJSON();
    assert.equal(payload.revision,cloudMemory.revision);
    cloudMemory={revision:payload.revision+1,records:payload.records};
    return route.fulfill({json:{revision:cloudMemory.revision}});
  });
  const cloudPanel=settings.getByRole("region",{name:"Kalıcı bulut hafızası"});
  await cloudPanel.getByRole("button",{name:"Bulut durumunu kontrol et"}).click();
  await cloudPanel.getByText("Deneme projesi",{exact:true}).waitFor();
  const acceptCloudDialog=dialog=>dialog.accept();
  page.on("dialog",acceptCloudDialog);
  await cloudPanel.getByRole("button",{name:"Onayla",exact:true}).click();
  await cloudPanel.getByText("Bulut önerisi onaylandı.",{exact:true}).waitFor();
  assert.equal(cloudMemory.records[0].approved,true);
  await cloudPanel.getByRole("button",{name:"Düzenle",exact:true}).click();
  await cloudPanel.getByRole("textbox",{name:"Bulut kayıt metni"}).fill("Güncel proje");
  await cloudPanel.getByRole("button",{name:"Kaydet",exact:true}).click();
  await cloudPanel.getByText("Güncel proje",{exact:true}).waitFor();
  await cloudPanel.getByRole("button",{name:"Bulut kopyasını temizle",exact:true}).click();
  await cloudPanel.getByText("Bulut hafızası temizlendi.",{exact:true}).waitFor();
  assert.deepEqual(cloudMemory,{revision:4,records:[]});
  assert.equal(await cloudPanel.getByRole("button",{name:"İlk kopyayı oluştur",exact:true}).count(),0);
  await cloudPanel.getByRole("button",{name:"Bulut durumunu kontrol et"}).click();
  await cloudPanel.getByText("Bulut sürümü: 4 · 0 kayıt",{exact:true}).waitFor();
  await page.unroute(base+"/api/memory");
  page.off("dialog",acceptCloudDialog);
  console.log("OK cloud memory browser fixture: approve, edit, clear, reload and no stale import");
  await page.getByRole("button",{name:"Hesap ve veri"}).click();
  await page.getByText("Pro",{exact:true}).first().waitFor();
  const remove=settings.getByRole("button",{name:"Sohbet geçmişini sil",exact:true});
  assert.equal(await remove.isVisible(),false);
  await settings.locator("summary").filter({hasText:"Geçmişi sil"}).click();
  await remove.waitFor();
  await page.getByRole("button",{name:"Üyelik ve kullanım"}).click();
  await page.getByRole("heading",{name:"Üyelik planları"}).waitFor();
  const plans=page.getByRole("region",{name:"Üyelik seçenekleri"});
  await plans.waitFor();
  assert.equal(await plans.locator(".plans-card").count(),3);
  for(const [title,price,allowance] of [["Free","0","Auto"],["NEXUS Pro","249","2 USD"],["NEXUS Pro Plus","499","5 USD"]]){
    const card=plans.getByRole("article",{name:title,exact:true});
    assert.match(await card.locator(".plans-price").innerText(),new RegExp(price+"\\s*TL"));
    assert.equal(await card.locator(".pass-amount").innerText(),allowance);
  }
  const extra=page.getByRole("region",{name:"Ek kredi",exact:true});
  assert.match(await extra.locator(".plans-price").innerText(),/149\s*TL/);
  assert.match(await extra.innerText(),/1,5 USD/);
  assert.equal(await page.getByRole("button",{name:"Pro üyeliği",exact:true}).isDisabled(),true);
  for(const width of [320,390,1280]){
    await page.setViewportSize({width,height:740});
    for(const card of await plans.locator(".plans-card").all()){
      const bounds=await card.boundingBox();
      assert.ok(bounds && bounds.x>=0 && bounds.x+bounds.width<=width+1);
    }
  }
  console.log("OK membership pass pricing, allowances, disabled checkout and responsive layout");
  await page.goto(base+"/");
  chats.push({
    id: "phone-chat", user_id: user.id, title: "Telefonda açıldı",
    archived: false, updated_at: new Date().toISOString(),
    messages: [{ id: "phone-message", role: "user", content: "Cihazlar arası örnek", createdAt: 1 }],
  });
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  const syncedChat = page.locator(".chat-select").filter({ hasText: "Telefonda açıldı" });
  await syncedChat.waitFor();
  assert.equal(await page.getByText("foreign-chat-marker", { exact: true }).count(), 0);
  await page.keyboard.press("Escape");
  console.log("OK a new chat from the same account appears without reloading");
  // Saved private history is renderable without access to paid generation.
  const imageId="00000000-0000-4000-8000-000000000103";
  const foreignAccount="00000000-0000-4000-8000-000000000002";
  const savedImageCaption="Görsel geçmişi kayıtlı örnek";
  chats.unshift({
    id:"saved-image-chat",user_id:user.id,title:"Görsel geçmişi",archived:false,updated_at:new Date().toISOString(),
    messages:[{id:"saved-image-message",role:"assistant",content:savedImageCaption,createdAt:1,imageAssetId:imageId}],
  });
  let imageStatusAccount=user.id,objectAvailable=true,imageRequests=0;
  const fixtureJpeg=Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/ALkAH//Z","base64");
  await page.unroute(base+"/api/status");
  await page.route(base+"/api/status",route=>route.fulfill({json:{model:"auto",provider:"OPENROUTER",configured:true,accountId:imageStatusAccount,plan:"free",imageHistoryEnabled:true,imageStudioEnabled:false}}));
  await page.route(base+"/api/image/assets/"+imageId,route=>{
    imageRequests++;
    return route.fulfill(objectAvailable?{contentType:"image/jpeg",body:fixtureJpeg,headers:{"cache-control":"no-store"}}:{status:404,headers:{"cache-control":"no-store"}});
  });
  await page.reload();
  await page.getByText(savedImageCaption,{exact:true}).waitFor();
  const historyPhoto=page.locator(".generated-image-card img");
  await historyPhoto.waitFor();
  await page.waitForFunction(()=>{const image=document.querySelector(".generated-image-card img");return image?.complete&&image.naturalWidth>0;});
  assert.equal(await historyPhoto.getAttribute("src"),"/api/image/assets/"+imageId);
  assert.equal(await page.getByRole("button",{name:/Görsel üret/}).count(),0);
  await page.getByText(savedImageCaption,{exact:true}).hover();
  await page.getByRole("button",{name:"Yeni dal",exact:true}).click();
  await page.locator(".chat-select").filter({hasText:"Dal: Görsel geçmişi"}).waitFor();
  assert.equal(await historyPhoto.getAttribute("src"),"/api/image/assets/"+imageId);
  objectAvailable=false;
  await page.reload();
  await page.getByText("Görsel şu anda görüntülenemiyor. Sohbet metni korunuyor.",{exact:true}).waitFor();
  assert.equal(await page.getByText(savedImageCaption,{exact:true}).isVisible(),true);
  const priorImageRequests=imageRequests;
  imageStatusAccount=foreignAccount;
  await page.reload();
  await page.getByText("Kaydedilmiş görsel şu anda görüntülenemiyor.",{exact:true}).waitFor();
  assert.equal(await page.getByText(savedImageCaption,{exact:true}).isVisible(),true);
  assert.equal(await historyPhoto.count(),0);
  assert.equal(imageRequests,priorImageRequests);
  console.log("OK saved private image reload, fork, missing object and stale account status without generation entitlement");
  // The image endpoint is mocked; sending a clear image request must use the
  // authorized image path exactly once, not the text completion provider.
  let generated=0,imageFail=false,unexpectedTextRequests=0,semanticRequests=0;
  const typoImagePrompt="Bana elinde muz tutan maymun ya";
  durable.replyWith(body=>{
    if(body?.messages?.at(-1)?.content===typoImagePrompt){
      assert.equal(body.semanticImageRouting,true);
      semanticRequests++;
      return new Response(null,{status:204,headers:{"X-Nexus-Tool-Intent":"image","X-Nexus-Tool-Dispatch":"client_image"}});
    }
    unexpectedTextRequests++;
    throw Error("Unexpected durable text fallback");
  });
  await page.route(base+"/api/image/generate",route=>{
    generated++;
    const request=route.request();
    assert.deepEqual(request.postDataJSON(),{prompt:generated>=3?typoImagePrompt:"Bana elinde muz tutan maymun üret",size:"1024x1024"});
    assert.equal(request.headers()["x-nexus-image-account"],user.id);
    return imageFail?route.fulfill({status:504,json:{error:"provider_timeout"}}):route.fulfill({contentType:"image/jpeg",body:fixtureJpeg});
  });
  await page.unroute(base+"/api/status");
  await page.route(base+"/api/status",route=>route.fulfill({json:{model:"auto",provider:"OPENROUTER",configured:true,accountId:user.id,plan:"pro",imageHistoryEnabled:true,imageStudioEnabled:false}}));
  await page.reload();
  const imageDraft=page.locator(".composer-box textarea");
  await imageDraft.waitFor();
  const imageArea=page.getByRole("group",{name:"Çalışma alanı seçimi"});
  const beforeImageTurn=durable.starts;
  await imageDraft.fill("Bana elinde muz tutan maymun üret");
  await page.getByTitle("Gönder",{exact:true}).click();
  await page.getByText("Dosya analizi ve görsel üretimi için Çalışma moduna geç.",{exact:true}).first().waitFor();
  assert.equal(generated,0);
  assert.equal(durable.starts,beforeImageTurn);
  await imageArea.getByRole("button",{name:"Çalışma",exact:true}).click();
  assert.equal(await imageDraft.inputValue(),"Bana elinde muz tutan maymun üret");
  await page.getByTitle("Gönder",{exact:true}).click();
  await page.getByText("Bu hesapta görsel oluşturma erişimi etkin değil.",{exact:true}).first().waitFor();
  assert.equal(generated,0);
  assert.equal(durable.starts,beforeImageTurn);
  await page.unroute(base+"/api/status");
  await page.route(base+"/api/status",route=>route.fulfill({json:{model:"auto",provider:"OPENROUTER",configured:true,accountId:user.id,plan:"pro",imageHistoryEnabled:true,imageStudioEnabled:true}}));
  await page.reload();
  await imageDraft.waitFor();
  assert.equal(await imageArea.getByRole("button",{name:"Çalışma",exact:true}).getAttribute("aria-pressed"),"true");
  await imageDraft.fill("Bana elinde muz tutan maymun üret");
  await page.getByText(/Görsel oluşturulacak ·/).waitFor();
  await page.getByTitle("Gönder",{exact:true}).click();
  await page.getByText("Görsel oluşturuldu. Bu oturumda görüntülenebilir; saklamak için indir.",{exact:true}).waitFor();
  assert.equal(generated,1);
  imageFail=true;
  await imageDraft.fill("Bana elinde muz tutan maymun üret");
  await page.getByTitle("Gönder",{exact:true}).click();
  await page.getByText("Görsel sağlayıcısı zamanında yanıt vermedi.",{exact:true}).waitFor();
  assert.equal(generated,2);
  assert.equal(unexpectedTextRequests,0);
  imageFail=false;
  await imageDraft.fill(typoImagePrompt);
  await page.getByTitle("Gönder",{exact:true}).click();
  await page.waitForFunction(()=>document.querySelectorAll(".generated-image-card img").length>=2);
  assert.equal(semanticRequests,1);
  assert.equal(durable.starts,beforeImageTurn+1);
  assert.equal(generated,3);
  // Count actual user messages, not titles, accessibility labels or other chrome.
  assert.equal(await page.locator(".message-row.user .message-content").getByText(typoImagePrompt,{exact:true}).count(),1);
  assert.equal(unexpectedTextRequests,0);
  durable.replyWith(null);
  await page.unroute(base+"/api/image/generate");
  console.log("OK automatic image dispatch with authorization and no real inference");


  const previewFixture = ["```html", '<!doctype html><html><head><style>@import url("/canvas-fixture.css"); h2{color:rgb(11, 22, 33)}</style></head><body>',
    "<h2>Canvas örneği</h2><script>document.body.dataset.fixture = 'ran'</script>",
    '<img src="/canvas-fixture.png" alt="Örnek görsel"><a href="/canvas-fixture">Örnek bağlantı</a>',
    '<svg viewBox="0 0 8 8"><rect width="8" height="8"/></svg></body></html>', "```"].join("\n");
  chats.unshift({id:"canvas-fixture-chat",user_id:user.id,title:"Canvas kontrolü",archived:false,
    updated_at:new Date(Date.now()+1000).toISOString(),messages:[{id:"canvas-fixture-message",role:"assistant",content:previewFixture,createdAt:1,workspaceArea:"work"}]});
  let previewRequests=0;
  await page.route(base+"/canvas-fixture*",route=>{previewRequests++;return route.fulfill({status:404});});
  await page.reload();
  await page.locator(".chat-select").filter({hasText:"Canvas kontrolü"}).click();
  await page.getByTitle("Canvas çalışma alanında aç",{exact:true}).click();
  await page.getByLabel("Canvas dosya adı",{exact:true}).fill("Canvas örneği");
  const canvasDownload=page.waitForEvent("download");
  await page.locator(".canvas-panel").getByTitle("İndir",{exact:true}).click();
  assert.equal((await canvasDownload).suggestedFilename(),"Canvas örneği.html");
  console.log("OK Canvas download retains custom filename and HTML extension");
  await page.getByRole("button",{name:"Önizleme",exact:true}).click();
  const preview = page.locator('iframe[title="Canvas önizlemesi"]');
  assert.equal(await preview.getAttribute("sandbox"),"");
  assert.equal(await preview.getAttribute("referrerpolicy"),"no-referrer");
  const previewBody = preview.contentFrame();
  const previewHeading = previewBody.getByRole("heading",{name:"Canvas örneği"});
  await previewHeading.waitFor();
  assert.equal(await previewHeading.evaluate(heading=>getComputedStyle(heading).color),"rgb(11, 22, 33)");
  assert.equal(await previewBody.locator("svg rect").count(),1);
  assert.equal(await previewBody.getByText("Örnek bağlantı").getAttribute("href"),null);
  assert.equal(await previewBody.locator("[data-fixture=ran]").count(),0);
  assert.equal(previewRequests,0);
  console.log("OK static Canvas preview retains layout and SVG inside a no-script sandbox under nonce CSP");

  // Exercise explicit cloud controls using a revision-aware simulated server.
  let canvasCloudRow={revision:0,doc:null},canvasCloudWrites=0;
  await page.unroute(base+"/api/status");
  await page.route(base+"/api/status",route=>route.fulfill({json:{model:"auto",provider:"OPENROUTER",configured:true,accountId:user.id,plan:"pro",canvasCloudEnabled:true}}));
  await page.route(base+"/api/canvas/cloud",route=>{
    const request=route.request();
    assert.equal(request.headers()["x-nexus-canvas-account"],user.id);
    if(request.method()==="GET")return route.fulfill({json:canvasCloudRow});
    assert.equal(request.method(),"POST");
    canvasCloudWrites++;
    const body=request.postDataJSON();
    if(body.revision!==canvasCloudRow.revision)return route.fulfill({status:409,json:{error:"revision_conflict"}});
    canvasCloudRow={revision:body.revision+1,doc:body.doc};
    return route.fulfill({json:{revision:canvasCloudRow.revision}});
  });
  await page.reload();
  const cloudEditor=page.getByLabel("Canvas düzenleyici");
  await cloudEditor.waitFor();
  const cloudGroup=page.getByRole("group",{name:"Canvas bulut kopyası"});
  await cloudGroup.waitFor();
  const cloudButton=name=>cloudGroup.getByRole("button",{name,exact:true});
  await cloudEditor.fill("<h2>Bulut taslak A</h2>");
  await page.reload();
  await cloudEditor.waitFor();
  assert.equal(await cloudEditor.inputValue(),"<h2>Bulut taslak A</h2>");
  assert.equal(canvasCloudWrites,0);
  await cloudButton("Durumu kontrol et").click();
  await cloudGroup.getByText("Bulut kopyası yok",{exact:true}).waitFor();
  page.once("dialog",dialog=>dialog.accept());
  await cloudButton("Buluta kaydet").click();
  await cloudGroup.getByText("Bulut kopyası mevcut",{exact:true}).waitFor();
  assert.equal(canvasCloudRow.doc.content,"<h2>Bulut taslak A</h2>");
  await checkCanvasSync(page,base,cloudEditor,cloudGroup);
  // A simulated second device advanced the revision.
  canvasCloudRow={revision:canvasCloudRow.revision+1,doc:{...canvasCloudRow.doc,content:"<h2>Diğer cihaz</h2>"}};
  await cloudEditor.fill("<h2>Yerel taslak B</h2>");
  page.once("dialog",dialog=>dialog.accept());
  await cloudButton("Buluta kaydet").click();
  await cloudGroup.getByText("Bulut durumu kontrol edilmedi",{exact:true}).waitFor();
  assert.equal(await cloudEditor.inputValue(),"<h2>Yerel taslak B</h2>");
  assert.equal(canvasCloudRow.doc.content,"<h2>Diğer cihaz</h2>");
  page.once("dialog",dialog=>dialog.accept());
  await cloudButton("Yükle").click();
  await page.waitForFunction(()=>document.querySelector(".canvas-editor")?.value==="<h2>Diğer cihaz</h2>");
  page.once("dialog",dialog=>dialog.accept());
  await cloudButton("Buluttan sil").click();
  await cloudGroup.getByText("Bulut kopyası yok",{exact:true}).waitFor();
  assert.equal(canvasCloudRow.doc,null);
  assert.equal(await cloudEditor.inputValue(),"<h2>Diğer cihaz</h2>");
  page.once("dialog",dialog=>dialog.accept());
  await page.getByTitle("Canvas'ı kapat",{exact:true}).click();
  await cloudEditor.waitFor({state:"detached"});
  await page.unroute(base+"/api/canvas/cloud");
  await page.unroute(base+"/api/status");
  await page.route(base+"/api/status",route=>route.fulfill({json:{model:"auto",provider:"OPENROUTER",configured:true,accountId:imageStatusAccount,plan:"pro",imageHistoryEnabled:true,imageStudioEnabled:false}}));
  console.log("OK Canvas cloud manual save, reload, stale-device conflict, restore and deletion (simulated server)");
  await imageArea.getByRole("button",{name:"Sohbet",exact:true}).click();


  const firstPage = Array.from({length:100}, (_, index) => ({
    id:"page-"+String(index).padStart(3,"0"), user_id:user.id, title:"Geçmiş "+index,
    archived:false, updated_at:"2026-11-01T15:00:00Z", messages:[],
  }));
  const olderChat = {...firstPage[0],id:"page-100",title:"İkinci sayfadaki sohbet",updated_at:"2026-10-01T15:00:00Z"};
  const recoveredChat = {...olderChat,id:"page-101",title:"Yeniden denemede yüklenen sohbet"};
  let secondPageUnavailable = false;
  let includeRecoveredChat = false;
  let remoteOlderChat = olderChat;
  let conflictWrites = 0;
  let draftCloudAvailable = false;
  let draftWrites = 0;
  const chatRequests = "**/rest/v1/nexus_chats*";
  await page.unroute(chatRequests);
  await page.route(chatRequests, route => {
    const request = route.request();
    const query = new URL(request.url()).searchParams;
    if (request.method() === "PATCH" && query.get("id") === "eq.page-001") {
      draftWrites++;
      const update = request.postDataJSON();
      assert.equal(query.get("updated_at"),"eq."+firstPage[1].updated_at);
      assert.equal(update.title,"Bağlantı yokken düzenlenen sohbet");
      if (!draftCloudAvailable) return route.fulfill({status:503,json:{message:"Database unavailable"}});
      firstPage[1]={...firstPage[1],...update};
      return route.fulfill({json:[{id:update.id,updated_at:update.updated_at}]});
    }
    if (request.method() === "PATCH" && query.get("id") === "eq.page-100") {
      conflictWrites++;
      assert.equal(query.get("updated_at"),"eq."+olderChat.updated_at);
      assert.equal(query.get("user_id"),"eq."+user.id);
      assert.equal(request.postDataJSON().title,"Yereldeki düzenleme");
      remoteOlderChat={...olderChat,title:"Diğer cihazdaki sohbet",updated_at:"2026-11-10T15:00:00Z"};
      return route.fulfill({json:[]});
    }
    if (request.method() !== "GET") return route.fulfill({json:[]});
    if(query.get("order")!=="id.asc" || query.get("select")==="id,user_id,updated_at"){
      const requested=query.get("id");
      const all=[...firstPage,remoteOlderChat,...(includeRecoveredChat?[recoveredChat]:[])];
      const rows=requested?.startsWith("in.(")?all.filter(row=>requested.slice(4,-1).split(",").includes(row.id)):all;
      return route.fulfill({json:query.get("select")==="id,user_id,updated_at"?rows.map(({id,user_id,updated_at})=>({id,user_id,updated_at})):rows});
    }
    assert.equal(query.get("user_id"),"eq."+user.id);
    assert.equal(query.get("limit"),"100");
    if (!query.has("id")) return route.fulfill({json:firstPage});
    assert.equal(query.get("id"),"gt.page-099");
    if (secondPageUnavailable) return route.fulfill({status:503,json:{message:"Database unavailable"}});
    return route.fulfill({json:includeRecoveredChat?[remoteOlderChat,recoveredChat]:[remoteOlderChat]});
  });
  await page.reload();
  const olderChatLink = page.locator(".chat-select").filter({hasText:olderChat.title});
  await olderChatLink.waitFor();
  secondPageUnavailable = true;
  await page.reload();
  await olderChatLink.waitFor();
  assert.equal(await page.locator(".chat-select").filter({hasText:recoveredChat.title}).count(),0);
  includeRecoveredChat = true;
  secondPageUnavailable = false;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.locator(".chat-select").filter({hasText:recoveredChat.title}).waitFor();
  console.log("OK paginated chat history preserves the local backup and recovers after a failed page");

  const originalDraftRow=page.locator(".chat-list-item").filter({has:page.getByText("Geçmiş 1",{exact:true})});
  await originalDraftRow.hover();
  page.once("dialog",dialog=>dialog.accept("Bağlantı yokken düzenlenen sohbet"));
  const rejectedDraft=page.waitForResponse(response=>response.status()===503&&response.request().method()==="PATCH");
  await originalDraftRow.getByTitle("Yeniden adlandır",{exact:true}).click();
  await rejectedDraft;
  const draftStorageKey=`nexus_chats_v3_${user.id}_drafts`;
  const draftIsStored=()=>page.evaluate(key=>JSON.parse(sessionStorage.getItem(key)??"[]").some(chat=>chat.id==="page-001"),draftStorageKey);
  assert.equal(await draftIsStored(),true);
  assert.equal(firstPage[1].title,"Geçmiş 1");
  // A new tab has no session draft. The account cache must retain the failed write.
  await page.evaluate(key=>sessionStorage.removeItem(key),draftStorageKey);
  await page.reload();
  await page.locator(".chat-select").getByText("Bağlantı yokken düzenlenen sohbet",{exact:true}).waitFor();
  assert.equal(await draftIsStored(),true);
  draftCloudAvailable=true;
  await page.evaluate(()=>window.dispatchEvent(new Event("online")));
  await page.waitForFunction(key=>!JSON.parse(sessionStorage.getItem(key)??"[]").some(chat=>chat.id==="page-001"),draftStorageKey);
  assert.equal(firstPage[1].title,"Bağlantı yokken düzenlenen sohbet");
  const confirmedDraftWrites=draftWrites;
  await page.reload();
  await page.locator(".chat-select").getByText(firstPage[1].title,{exact:true}).waitFor();
  assert.equal(await draftIsStored(),false);
  assert.equal(draftWrites,confirmedDraftWrites);
  console.log("OK an unsent chat draft survives reload and clears after cloud acknowledgement");

  const olderChatRow=page.locator(".chat-list-item").filter({hasText:olderChat.title});
  await olderChatRow.hover();
  page.once("dialog",dialog=>dialog.accept("Yereldeki düzenleme"));
  await olderChatRow.getByTitle("Yeniden adlandır",{exact:true}).click();
  await page.getByText(/Sohbetin yerel kopyası korundu/).waitFor();
  assert.equal(conflictWrites,1);
  await page.reload();
  await page.locator(".chat-select").getByText("Diğer cihazdaki sohbet",{exact:true}).waitFor();
  await page.locator(".chat-select").getByText("Yerel kopya: Yereldeki düzenleme",{exact:true}).waitFor();
  await page.reload();
  await page.locator(".chat-select").getByText("Yerel kopya: Yereldeki düzenleme",{exact:true}).waitFor();
  assert.equal(await page.locator(".chat-select").getByText("Yerel kopya: Yereldeki düzenleme",{exact:true}).count(),1);
  assert.equal(conflictWrites,1);
  console.log("OK a stale chat write preserves the newer cloud version and recovers one local copy");

  await page.evaluate(() => {
    const channel = new BroadcastChannel("sb-example-auth-token");
    channel.postMessage({ event: "SIGNED_OUT", session: null });
    channel.close();
  });
  await page.waitForURL(base + "/login");
  assert.equal(await page.locator(".chat-select").getByText("Yerel kopya: Yereldeki düzenleme",{exact:true}).count(), 0);
  console.log("OK cross-tab sign-out hides the previous account");

} finally {
  await browser.close();
}
