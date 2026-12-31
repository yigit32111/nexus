import assert from "node:assert/strict";
import { build } from "esbuild";
import { chromium, webkit } from "playwright";
const result = await build({
  stdin: {
    resolveDir: process.cwd(),
    loader: "tsx",
    contents: `
import {createRoot} from "react-dom/client";
import {QuickBadge,QuickSettings} from "./components/QuickAnswers";
import CacheCenter from "./components/CacheCenter";
const en=location.search==="?en";
createRoot(document.body).render(<><QuickSettings account="fixture" en={en}/><QuickBadge model="verified/id/1/1700000000000/example/1" en={en} question="Fotosentez nedir?" regenerate={()=>document.title="fresh"}/><CacheCenter account="fixture"/></>);`,
  },
  bundle: true,
  jsx: "automatic",
  write: false,
  define: { "process.env.NODE_ENV": '"production"' },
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
      let votes = 0;
      await page.route("**/*", (route) => {
        const r = route.request();
        if (new URL(r.url()).pathname === "/api/cache") {
          if (r.method() === "POST") {
            assert.equal(r.postDataJSON().vote, "wrong");
            if (++votes === 1) return route.fulfill({ status: 503, json: {} });
          }
          return route.fulfill({
            json: {
              data: {
                policy: { ttl: {} },
                entries: [],
                health: { stage: "shadow" },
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
      await page.addScriptTag({ content: result.outputFiles[0].text });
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
      await page.locator("summary").first().press("Enter");
      await page
        .getByText(en ? "Incorrect" : "Yanlış bilgi", { exact: true })
        .click();
      await page.getByText(en ? "Could not send. Try again." : "Gönderilemedi. Tekrar deneyebilirsin.").waitFor();
      assert.equal(votes,1);
      await page.getByText(en ? "Incorrect" : "Yanlış bilgi", {exact:true}).click();
      await page
        .getByText(en ? "Received" : "Kaydedildi", { exact: true })
        .waitFor();
      await page
        .getByText(en ? "Generate with AI" : "Yapay zekâyla yeniden oluştur")
        .click();
      assert.equal(votes,2);
      assert.equal(await page.title(), "fresh");
      await page.getByText("Aç / Yenile").click();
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
