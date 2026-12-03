import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const base = process.env.SMOKE_URL || "http://127.0.0.1:3001";
const html = await readFile(".next/server/app/workspace.html", "utf8");
const browser = await chromium.launch();
try {
  const context = await browser.newContext();
  const user = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated" };
  const session = { access_token: "fixture-token", refresh_token: "fixture-refresh", expires_at: Math.floor(Date.now() / 1000) + 3600, user };
  await context.addCookies([{ name: "sb-example-auth-token", value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"), url: base }]);
  const page = await context.newPage();
  // Render the production client bundle with a fake session. The HTTP smoke suite tests the real middleware separately.
  await page.route(base + "/workspace", route => route.fulfill({ contentType: "text/html", body: html }));
  await page.route("https://example.supabase.co/**", route => route.fulfill({
    headers: { "access-control-allow-origin": "*" },
    json: route.request().url().includes("/auth/v1/user") ? user : [],
  }));

  const prompts = [];
  await page.route(base + "/api/chat", route => {
    const request = route.request().postDataJSON();
    prompts.push(request);
    return route.fulfill({ json: {
      model: request.excludeModel ? "fixture/second" : "fixture/first",
      reply: "Örnek yanıt " + prompts.length,
    } });
  });

  await page.goto(base + "/workspace#code");
  await page.getByRole("button",{name:"Code Lab",exact:true}).waitFor();
  await page.getByLabel("Sayısal kod").waitFor();
  assert.equal(await page.getByRole("button",{name:"Code Lab",exact:true}).getAttribute("aria-pressed"),"true");
  for(const width of [320,390,1280]){
    await page.setViewportSize({width,height:740});
    assert.ok(await page.locator(".nx-workspace").evaluate(el=>el.scrollWidth<=el.clientWidth+2));
  }
  await page.getByRole("button", { name: "Multi-AI" }).click();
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

  await page.getByRole("button", { name: "Agent Mode" }).click();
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

  await page.getByRole("button", { name: "Code Lab" }).click();
  await page.getByLabel("Sayısal kod").fill("print(6*7)");
  await page.getByRole("button", { name: "Çalıştır", exact: true }).click();
  assert.equal(await page.locator("pre[aria-live]").textContent(), "42");
  const downloadEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Çıktıyı indir" }).click();
  assert.equal((await downloadEvent).suggestedFilename(), "nexus-kod-ciktisi.txt");
  await page.getByRole("button", { name: "Dosyaya aktar" }).click();
  assert.equal(await page.getByLabel("Dosya içeriği").inputValue(), "42");
  console.log("OK workspace browser: comparison, synthesis, artifact transfer, agent approval, Code Lab");

  const home = await readFile(".next/server/app/index.html", "utf8");
  await page.route(base + "/", route => route.fulfill({contentType:"text/html",body:home}));
  const chats = ["visible", "archived"].map((id, index) => ({
    id, user_id:user.id, title:id, archived: Boolean(index), updated_at:new Date().toISOString(),
    messages:[{id,role:"user",content:"fixture-" + id,createdAt:1}],
  }));
  chats.push({ ...chats[0], id:"foreign", user_id:"00000000-0000-4000-8000-000000000002", title:"foreign-chat-marker" });
  await page.route("**/rest/v1/nexus_chats*", route => route.fulfill({
    json: route.request().method() === "GET" ? chats : [],
  }));
  await page.route(base + "/api/status", route => route.fulfill({json:{model:"auto",provider:"OPENROUTER",configured:true,accountId:user.id,plan:"free",premiumEnabled:false}}));
  // Model picker now renders the verified API catalog, not hard-coded featured entries.
  await page.route(base + "/api/models", route => route.fulfill({json:{models:[
    {id:"fixture/flash:free",name:"Fixture Flash",free:true,available:true},
    {id:"openai/gpt-6.2-astra",name:"GPT-6.2 Astra",free:false,available:false},
    {id:"anthropic/claude-haiku-5.5",name:"Claude Haiku 5.5",free:false,available:false},
    {id:"anthropic/claude-opus-5.5",name:"Claude Opus 5.5",free:false,available:false}
  ],total:4}}));
  let releaseStatus;
  const statusGate=new Promise(resolve=>{releaseStatus=resolve});
  await page.unroute(base + "/api/status");
  await page.route(base + "/api/status",async route=>{
    await statusGate;
    await route.fulfill({json:{model:"auto",provider:"OPENROUTER",configured:true,accountId:user.id,plan:"free",premiumEnabled:false}});
  });
  await page.goto(base + "/");
  try {
    await page.locator(".nexus-splash img").waitFor({state:"visible"});
    await page.getByText("6.5.0",{exact:true}).waitFor();
    assert.equal(await page.locator(".nexus-splash img").getAttribute("src"),"/icon.svg");
    console.log("OK branded loading state");
  } finally { releaseStatus(); }
  await page.getByText("fixture-visible", {exact:true}).waitFor();
  assert.equal(await page.getByText("foreign-chat-marker", {exact:true}).count(), 0);
  const deep = page.getByRole("button", { name: "Derin düşünme" });
  await deep.click();
  assert.equal(await deep.getAttribute("aria-pressed"), "true");
  await deep.click();
  await page.route(base + "/api/research", route => route.fulfill({json:{
    sources:[{title:"Örnek kaynak",text:"Kaynak özeti",url:"https://tr.wikipedia.org/?curid=1"}],
    coverage:"Örnek kapsam",unavailable:[],
  }}));
  await page.getByRole("button", {name:"Araştırma", exact:true}).click();
  await page.getByLabel("Araştırma konusu").fill("Örnek konu");
  await page.getByRole("button", {name:"Kaynakları ara"}).click();
  await page.getByRole("link", {name:"Örnek kaynak"}).waitFor();
  await page.getByRole("button", {name:"Workspace’te aç"}).click();
  await page.waitForURL(base + "/workspace#files");
  const researchDocument = page.getByLabel("Dosya içeriği");
  await researchDocument.waitFor();
  const documentText = await researchDocument.inputValue();
  assert.match(documentText, /Örnek konu/);
  assert.match(documentText, /Örnek kaynak\nhttps:\/\/tr\.wikipedia\.org\/\?curid=1\nKaynak özeti/);
  assert.equal(await page.evaluate(() => sessionStorage.getItem("nexus_pending_research")), null);
  await page.goto(base + "/");
  await page.getByText("fixture-visible", {exact:true}).waitFor();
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
  page.once("dialog", dialog => dialog.accept());
  await page.getByTitle("Sil", {exact:true}).click();
  await page.getByText("fixture-visible", {exact:true}).waitFor({state:"detached"});
  assert.equal(await page.getByText("fixture-archived",{exact:true}).count(),0);
  await page.locator(".chat-select").filter({hasText:"Yeni sohbet"}).waitFor();
  await page.getByRole("heading",{name:"Tek Platform. Sonsuz Olasılık.",exact:true}).waitFor();
  await page.locator(".nexus-welcome-logo img").waitFor({state:"visible"});
  assert.equal(await page.getByRole("button",{name:/Görsel üret/}).count(),0);
  await page.getByRole("button",{name:/Fikir geliştir/}).waitFor();
  await page.getByRole("button",{name:"Analiz et",exact:true}).click();
  assert.match(await page.locator(".composer-box textarea").inputValue(),/analiz et/);
  await page.locator(".composer-box textarea").fill("");
  const toolPicker=page.getByRole("dialog",{name:"Çalışma araçları"});
  await page.getByRole("button",{name:"Daha fazla",exact:true}).click();
  await toolPicker.waitFor({state:"visible"});
  assert.equal(await toolPicker.getByRole("link").count(),8);
  for(const id of ["projects","research","chart","code","files","compare","agent","workflow"]){
    assert.equal(await toolPicker.locator('a[href="/workspace#'+id+'"]').count(),1);
  }
  await page.keyboard.press("Escape");
  await toolPicker.waitFor({state:"hidden"});
  await page.locator(".sidebar").getByRole("button",{name:"Araçlar ve oluştur",exact:true}).click();
  await toolPicker.waitFor({state:"visible"});
  await toolPicker.getByRole("button",{name:"Araç menüsünü kapat"}).click();
  await toolPicker.waitFor({state:"hidden"});
  assert.equal(await page.locator(".nexus-rail").count(),0);
  assert.ok(await page.locator(".sidebar a[href=\x27/help\x27]").count()>0);
  for(const [width,height] of [[1366,620],[1280,740],[1536,864]]){
    await page.setViewportSize({width,height});
    const fits=await page.evaluate(()=>{
      const home=document.querySelector(".brand-home");
      const inside=(parent,child)=>{const a=parent.getBoundingClientRect(),b=child.getBoundingClientRect();return b.top>=a.top-2&&b.bottom<=a.bottom+2;};
      if(!home||document.querySelector(".nexus-rail"))return false;
      const heading=home.querySelector(".welcome-panel"),composer=home.querySelector(".composer-zone"),start=home.querySelector(".nexus-home-actions");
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
  }
  await mobile.getByRole("button",{name:"Sohbetler",exact:true}).click();
  await page.locator(".sidebar.mobile-open").waitFor({state:"visible"});
  await page.locator(".mobile-scrim").click({position:{x:315,y:200}});
  await page.locator(".sidebar.mobile-open").waitFor({state:"detached"});
  assert.equal(await mobile.getByRole("button",{name:"Yeni sohbet",exact:true}).isEnabled(),true);
  assert.equal(await mobile.getByRole("link",{name:"Araçlar",exact:true}).getAttribute("href"),"/workspace");
  await mobile.getByRole("button",{name:"Hesabım",exact:true}).click();
  await page.getByRole("heading",{name:"Hesap ve veri",exact:true}).waitFor();
  await page.getByRole("button",{name:"Ayarları kapat",exact:true}).click();
  await page.setViewportSize({width:1280,height:740});
  assert.equal(await mobile.isVisible(),false);
  console.log("OK warm welcome, dedicated mobile tabs, drawer, account, and composer bounds");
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
  await page.getByTitle("Kaydı durdur",{exact:true}).click();
  await page.getByTitle("NEXUS Live — Tam ekran eller serbest sesli sohbet").click();
  await page.getByRole("button",{name:"Mikrofonu aç",exact:true}).click();
  await page.getByText("Dinliyor…",{exact:true}).waitFor();
  await page.evaluate(()=>window.testRecognizer.onerror({error:"not-allowed"}));
  await page.getByText(/Mikrofon veya konuşma tanıma izni verilmedi/).waitFor();
  await page.getByTitle("Canlı sohbeti bitir").click();
  console.log("OK browser voice controls with simulated speech and permission failure");
  // Verify that the chat toggle reaches the server and returned evidence renders as a clickable source.
  await page.unroute(base+"/api/chat");
  await page.route(base+"/api/chat",route=>{
    const request=route.request().postDataJSON();
    assert.equal(request.preferences.webSearch,true);
    return route.fulfill({json:{model:"fixture/flash:free",reply:"Araştırma yanıtı [1]",webSources:[{title:"NASA örnek kaynağı",url:"https://www.nasa.gov/news",coverage:"Resmî kaynak"}]}});
  });
  const webToggle=page.getByRole("button",{name:"Web ara",exact:true});
  if(await webToggle.getAttribute("aria-pressed")!=="true")await webToggle.click();
  await page.locator(".composer-box textarea").fill("NASA hakkında araştır");
  await page.getByTitle("Gönder",{exact:true}).click();
  await page.getByText("Araştırma yanıtı",{exact:true}).waitFor();
  const sourceLink=page.getByRole("link",{name:/NASA örnek kaynağı/});
  const sourcePanel=page.locator(".web-source-panel").last();
  const sourceSummary=sourcePanel.locator("summary");
  const answer=page.getByText("Araştırma yanıtı",{exact:true});
  await sourceSummary.waitFor();
  assert.equal(await sourcePanel.getAttribute("open"),null);
  assert.equal(await sourcePanel.locator("a").first().isVisible(),false);
  assert.equal(await answer.isVisible(),true);
  assert.equal(await page.getByText("Araştırma yanıtı [1]",{exact:true}).count(),0);
  const answerBounds=await answer.boundingBox(), sourceBounds=await sourceSummary.boundingBox();
  assert.ok(answerBounds && sourceBounds && answerBounds.y+answerBounds.height<=sourceBounds.y+1);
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
  await page.unroute(base+"/api/chat");
  await page.route(base+"/api/chat",route=>{
    const request=route.request().postDataJSON();
    assert.equal(request.preferences.webSearch,false);
    assert.equal(request.preferences.skipResponseCache,true);
    assert.equal(request.messages.at(-2).role,"assistant");
    assert.match(request.messages.at(-1).content,/adım adım genişlet/);
    return route.fulfill({json:{model:"fixture/flash:free",reply:"Ayrıntılı araştırma açıklaması"}});
  });
  await page.getByRole("button",{name:"Daha detaylı",exact:true}).click();
  await page.getByText("Ayrıntılı araştırma açıklaması",{exact:true}).waitFor();
  assert.equal(await webToggle.getAttribute("aria-pressed"),"true");
  await webToggle.click();
  assert.equal(await webToggle.getAttribute("aria-pressed"),"false");
  console.log("OK integrated web toggle and source links");

  // Serve real NEXUS SSE wire frames rather than a JSON-only completion fixture.
  await page.unroute(base+"/api/chat");
  await page.route(base+"/api/chat",route=>{
    const request=route.request().postDataJSON();
    assert.equal(request.stream,true);
    const frames=[
      {type:"reasoning",text:"Örnek düşünme"},
      {type:"content",text:"İstanbul "},
      {type:"content",text:"akış testi başarılı."},
      {type:"web_sources",sources:[{title:"Akış kaynak örneği",url:"https://example.com/test"}]},
      {type:"usage",usage:{model:"fixture/flash:free",promptTokens:22,completionTokens:8,estimated:false,costMicrousd:0,stageMs:{research:450,providerFirstContent:800},knowledge:{mode:"hybrid",vectorStatus:"used",scanned:4,selected:2,lexicalMatches:2,vectorMatches:1,selectedVectors:1,rpcRows:2,rejectedScope:0,rejectedVersion:0,rejectedInvalid:0,rejectedLowScore:1,rawBestSimilarity:0.87,vectorThreshold:0.45,indexedBefore:3,indexWritten:1,bestSimilarity:0.87,lexicalMs:4,embeddingMs:320,vectorQueryMs:85}}}
    ];
    return route.fulfill({contentType:"text/event-stream; charset=utf-8",body:frames.map(f=>"data: "+JSON.stringify(f)+"\r\n\r\n").join("")+"data: [DONE]"});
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
  console.log("OK browser SSE completion, UTF-8 content, sources and usage metrics");


  console.log("OK deleting the last visible chat opens a fresh conversation");
  const account = page.getByRole("button",{name:"Hesap menüsü",exact:true});
  const accountMenu = page.getByRole("navigation",{name:"Hesap seçenekleri"});
  const sidebarWorkspace=page.locator(".sidebar").getByRole("link",{name:"Çalışma alanı",exact:true});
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
  assert.equal(await settings.locator(".settings-card").count(),5);
  await page.setViewportSize({width:320,height:740});
  const settingsBounds=await settings.boundingBox();
  assert.ok(settingsBounds && settingsBounds.x>=0 && settingsBounds.x+settingsBounds.width<=320);
  await settings.getByRole("button",{name:"Hafıza",exact:true}).click();
  await settings.getByRole("heading",{name:"Hafıza ve kişiselleştirme"}).waitFor();
  await settings.getByRole("button",{name:"Genel",exact:true}).click();
  await page.setViewportSize({width:1280,height:740});
  console.log("OK one-click account navigation and responsive redesigned settings");
  const infrastructure=settings.getByLabel("Altyapı durumları");
  await infrastructure.getByText("Karar motoru",{exact:true}).waitFor();
  assert.equal(await infrastructure.locator("input, select, button").count(),0);
  await infrastructure.getByText("Model yönlendirme",{exact:true}).waitFor();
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
  await page.getByText("Free",{exact:true}).first().waitFor();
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
  await page.evaluate(() => {
    const channel = new BroadcastChannel("sb-example-auth-token");
    channel.postMessage({ event: "SIGNED_OUT", session: null });
    channel.close();
  });
  await page.waitForURL(base + "/login");
  assert.equal(await page.getByText("fixture-visible", {exact:true}).count(), 0);
  console.log("OK cross-tab sign-out hides the previous account");

} finally {
  await browser.close();
}

