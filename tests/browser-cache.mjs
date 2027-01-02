import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { build } from "esbuild";
import { chromium, webkit } from "playwright";
const result = await build({
  stdin: {
    resolveDir: process.cwd(),
    loader: "tsx",
    contents: `
import {createRoot} from "react-dom/client";
import {AnswerExtras,QuickSettings} from "./components/QuickAnswers";
import {MessageRow} from "./components/MessageRow";
import ContributionConsent from "./components/ContributionConsent";
import CacheCenter from "./components/CacheCenter";
const en=location.search==="?en";
const model = "verified/id/1/1700000000000/example/1";
const message = {role:"assistant", content:"Örnek cevap.", createdAt:1700000000000};
const props = {area:"chat", isLastAssistant:true, previous:{role:"user", content:"Fotosentez nedir?"},
  onRegenerate:()=>document.title="fresh"};
createRoot(document.body).render(<>
  <ContributionConsent first account="fixture" en={en}/>
  <div id="community"><MessageRow {...props} message={{...message,modelId:model+"/community"}}/></div>
  <QuickSettings account="fixture" en={en}/>
  <div id="normal"><MessageRow {...props} message={message}/></div>
  <div id="manual"><MessageRow {...props} message={{...message,modelId:model+"/manual"}}/></div>
  <div id="catalog"><AnswerExtras model={model} en={en} question="Fotosentez nedir?" feedback="down"/></div>
  <main className="n51-admin admin-hub"><div className="n51-main"><CacheCenter account="fixture"/></div></main>
</>);`,
  },
  bundle: true,
  outfile: "cache.js",
  jsx: "automatic",
  write: false,
  define: { "process.env": "{}", "process.env.NODE_ENV": '"production"' },
  plugins: [{name:"test-components",setup(builder) {
    builder.onResolve({filter:/^next\/(image|dynamic)$/},({path})=>({path,namespace:"fixture"}));
    builder.onLoad({filter:/.*/,namespace:"fixture"},({path})=>({
      contents:path==="next/image" ? "export default ()=>null" :
        'import {lazy} from "react"; export default load=>lazy(()=>load().then(component=>({default:component})))',
      resolveDir:process.cwd(),
    }));
  }}],
});
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
    for (const en of [false, true]) {
      const context = await browser.newContext({
        viewport: { width: 320, height: 660 },
      });
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      let permission={prompt:true,revision:null,enabled:false};
      let review={id:"entry",version:1,model_id:"fixture/luna",category:"math",status:"pending",question:"8 × 4",answer:"30",expected:32,occurrences:2,hits:0};
      let votes = 0, record, accept = false;
      const policy = { ttl: {}, enabled: true, manual_audience: "owner", epoch: crypto.randomUUID() };
      page.on("dialog", d=>accept ? d.accept() : d.dismiss());
      await page.route("**/*", (route) => {
        const r = route.request();
        if (new URL(r.url()).pathname === "/api/cache") {
          const scope=new URL(r.url()).searchParams.get("scope");
          if(scope==="consent"){
            assert.equal(r.headers()["x-nexus-chat-account"],"fixture");
            if(r.method()==="POST"){
              const data=r.postDataJSON();
              assert.equal(data.action,"contributionConsent");
              assert.equal(data.noticeVersion,1);assert.equal(data.revision,permission.revision);
              permission={enabled:data.enabled,prompt:false,revision:crypto.randomUUID()};
            }
            return route.fulfill({json:{data:permission}});
          }
          if(scope==="review"){
            const show=new URL(r.url()).searchParams.get("status")===review?.status;
            return route.fulfill({json:{data:{entries:show?[review]:[],count:show?1:0}}});
          }
          if (r.method() === "POST") {
            const body=r.postDataJSON();
            if(body.action==="reviewContribution"){
              assert.equal(body.id,"entry");assert.equal(body.version,review.version);
              if(body.decision==="approve"){
                assert.equal(body.answer,"32");assert.equal(body.reviewed,true);
                review={...review,status:"approved",answer:"32",version:2};
              }else{assert.equal(body.decision,"remove");review=null;}
              return route.fulfill({json:{data:true}});
            }
            if (body.action === "manualAudience") {
              assert.equal(r.headers()["x-nexus-chat-account"], "fixture");
              assert.equal(body.epoch, policy.epoch);
              assert.ok(["owner", "all"].includes(body.audience));
              policy.manual_audience = body.audience;
              policy.epoch = crypto.randomUUID();
              return route.fulfill({json:{data:true}});
            }
            if(body.action==="saveManual"){
              assert.equal(body.reviewed,true);
              assert.equal(body.publish,true);
              assert.equal(body.source,undefined);
              assert.equal(body.aliases[0],"Şuan hangi yıldayız?");
              assert.equal(r.headers()["x-nexus-chat-account"],"fixture");
              record={...body,model:"manual-1",category:"manual",id:"a",version:1,status:"VERIFIED",
                verified_at:new Date().toISOString(),expires_at:new Date(Date.now()+86400000).toISOString()};
              return route.fulfill({json:{data:true}});
            }
            assert.equal(r.postDataJSON().vote, "wrong");
            if (++votes === 1) return route.fulfill({ status: 503, json: {} });
          }
          return route.fulfill({
            json: {
              data: {
                policy,
                entries: record?[record]:[], versions:[],
                health: { stage: "100",global:true },
              },
            },
          });
        }
        return route.fulfill({
          contentType: "text/html",
          body: "<!doctype html><style>*{box-sizing:border-box}body{margin:8px}</style><body></body>",
        });
      });
      await page.goto("https://example.invalid/" + (en ? "?en" : ""));
      await page.addStyleTag({content:":root{--panel:#13171a;--text:#fafafa;--muted:#abb5be;--line:#353b42;--panel-2:#20262c;--bg:#0c1014;font:15px Arial;background:var(--bg);color:var(--text)}"+readFileSync("app/styles/workspace/welcome-admin.css","utf8")+readFileSync("app/admin/dashboard.css","utf8")});
      await page.addScriptTag({ content: result.outputFiles[0].text });
      const modal=page.getByRole("dialog");
      await modal.waitFor();
      assert.ok(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth));
      assert.match(await modal.textContent(),en?/same rules/:/aynı kural/);
      await modal.getByRole("button",{name:en?"Allow":"Reddet",exact:true}).click();
      await modal.waitFor({state:"hidden"});
      assert.equal(permission.enabled,en);
      accept=true;
      if(!en)await page.getByRole("button",{name:"Katkı izni ver"}).click();
      await page.getByRole("button",{name:en?"Withdraw permission":"İznimi geri çek"}).click();
      await page.getByText(en?"Sharing off":"Katkı izni kapalı",{exact:true}).waitFor();
      assert.equal(permission.enabled,false);assert.equal(permission.prompt,false);
      const queue=page.getByRole("region",{name:"Kullanıcı katkıları"});
      await queue.getByLabel("İncelenecek yanıt").fill("32");
      await queue.getByText("Bu modelde yayımla").click();
      await queue.getByText("Yanıt onaylandı · fixture/luna").waitFor();
      await queue.getByText("Yayımlananlar").click();
      await queue.getByText("Yayından kaldır ve sil").click();
      await queue.getByText("Yanıt yayından kaldırıldı.").waitFor();
      assert.equal(review,null);
      accept=false;
      assert.equal(await page.locator("#community").innerHTML(),await page.locator("#normal").innerHTML());
      const pref = page.getByRole("checkbox").first();
      await pref.waitFor();
      assert.equal(await pref.isChecked(), false);
      const semantic=page.getByRole("checkbox",{name:en?"Allow semantic matching":"Anlamsal eşleşmeye izin ver"});
      const fresh=page.getByRole("checkbox",{name:en?"Always generate fresh answers":"Her zaman yeni cevap oluştur"});
      assert.ok(await semantic.isDisabled());
      await pref.press("Space");
      await semantic.check();
      await fresh.check();
      assert.equal(await pref.isChecked(),false);
      assert.ok(await semantic.isDisabled());
      assert.equal(await semantic.isChecked(),false);
      await pref.check();
      assert.equal(await fresh.isChecked(),false);
      const other=await page.context().newPage();
      await other.route("**/*",route=>route.fulfill({contentType:"text/html",body:"<p>fixture</p>"}));
      await other.goto("https://example.invalid/other");
      await other.evaluate(()=>localStorage.setItem("quick-v1/someone-else",'{"fresh":true}'));
      assert.equal(await pref.isChecked(),true);
      await other.evaluate(()=>localStorage.setItem("quick-v1/fixture",'{"verified":true,"fresh":true}'));
      await page.waitForFunction(()=>!document.querySelector('input[type="checkbox"]').checked);
      assert.ok(await fresh.isChecked());
      await other.close();
      await pref.check();
      assert.ok(await pref.isChecked());
      const catalog = page.locator("#catalog");
      assert.equal(await catalog.locator("a").count(), 1);
      assert.doesNotMatch(await catalog.textContent(), /hızlı yanıt|quick answer|kredi|credit|⚡/i);
      await catalog
        .getByText(en ? "Incorrect" : "Yanlış bilgi", { exact: true })
        .click();
      await catalog.getByText(en ? "Could not send. Try again." : "Gönderilemedi. Tekrar deneyebilirsin.").waitFor();
      assert.equal(votes,1);
      await catalog.getByText(en ? "Incorrect" : "Yanlış bilgi", {exact:true}).click();
      await catalog
        .getByText(en ? "Received" : "Kaydedildi", { exact: true })
        .waitFor();
      assert.equal(votes,2);
      const manual = page.locator("#manual");
      assert.equal(await manual.innerHTML(), await page.locator("#normal").innerHTML());
      assert.doesNotMatch(await manual.textContent(), /owner|yönetici|kayıtlı yanıt|saved reply|kredi|credit|⚡/i);
      await manual.getByText("Yeniden üret").click();
      assert.equal(await page.title(), "fresh");
      const panel=page.locator("#knowledge");
      const only = panel.getByRole("button", {name:"Sadece ben"});
      const all = panel.getByRole("button", {name:"Tüm kullanıcılar"});
      assert.equal(await only.getAttribute("aria-pressed"), "true");
      await all.click();
      assert.equal(policy.manual_audience, "owner");
      accept = true;
      await all.click();
      await panel.getByText("Tüm kullanıcılar seçildi.").waitFor();
      assert.equal(await all.getAttribute("aria-pressed"), "true");
      await panel.getByRole("button", { name: "Yenile", exact: true }).click();
      await panel.getByRole("button", { name: "Tüm kullanıcılar", pressed: true, disabled: false }).waitFor();
      await only.click();
      await panel.getByText("Sadece ben seçildi.").waitFor();
      assert.equal(policy.manual_audience, "owner");
      await panel.getByText("Yıl örneğini kullan").click();
      const preview=panel.locator(".qa-preview .qa-answer");
      const year=new Intl.DateTimeFormat("tr-TR",{year:"numeric",timeZone:"Europe/Istanbul"}).format(new Date());
      assert.equal(await preview.textContent(),"Şu an "+year+" yılındayız.");
      await panel.getByText("Onayla ve yayımla").click();
      await panel.getByText("Yanıt onaylandı.").waitFor();
      assert.equal(await panel.locator(".qa-record a").count(),0);
      await panel.getByLabel("Hazır cevap kullan").selectOption("a");
      assert.equal(await preview.textContent(),"Şu an "+year+" yılındayız.");
      await panel.getByRole("button",{name:"Düzenle",exact:true}).click();
      assert.equal(await panel.locator(".qa-write textarea").first().inputValue(),"Şu an {{yıl}} yılındayız.");
      await panel.getByText("Kullanım istatistikleri").click();
      await page.getByText("Genel bakış · UTC").waitFor();
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await context.close();
    }
    console.log(engine.name(), "cache UI OK");
  } finally {
    await browser.close();
  }
}
