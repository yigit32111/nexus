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
      const page = await browser.newPage({
        viewport: { width: 320, height: 660 },
      });
      page.setDefaultTimeout(5000);
      await page.route("**/*", (route) => {
        const r = route.request();
        if (new URL(r.url()).pathname === "/api/cache") {
          if (r.method() === "POST")
            assert.equal(r.postDataJSON().vote, "wrong");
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
      await pref.press("Space");
      assert.ok(await pref.isChecked());
      await page.locator("summary").first().press("Enter");
      await page
        .getByText(en ? "Incorrect" : "Yanlış bilgi", { exact: true })
        .click();
      await page
        .getByText(en ? "Received" : "Kaydedildi", { exact: true })
        .waitFor();
      await page
        .getByText(en ? "Generate with AI" : "Yapay zekâyla yeniden oluştur")
        .click();
      assert.equal(await page.title(), "fresh");
      await page.getByText("Aç / Yenile").click();
      await page.getByText("Genel bakış · UTC").waitFor();
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await page.close();
    }
    console.log(engine.name(), "cache UI OK");
  } finally {
    await browser.close();
  }
}
