import assert from "node:assert/strict";
import { devices } from "playwright";

const iphone = devices["iPhone 13"];

// Exercise both standalone signals independently. This simulates lifecycle
// notifications; Playwright does not install an app on an iOS home screen.
export async function checkMobile(browser, base, { cookie, user, renderHome }) {
  const engine = browser.browserType().name();
  const context = await browser.newContext({ ...iphone, viewport: iphone.screen, serviceWorkers: "block" });
  try {
    await context.addCookies([cookie]);
    await context.addInitScript(useAppleFlag => {
      if (useAppleFlag) {
        Object.defineProperty(navigator, "standalone", { value: true });
      } else {
        const media = window.matchMedia.bind(window);
        window.matchMedia = query => query === "(display-mode: standalone)" ? media("all") : media(query);
      }
    }, engine === "webkit");
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const dialog = page.locator(".nexus-startup-intro");
    const skip = dialog.getByRole("button", { name: "Atla" });
    const input = page.getByLabel("NEXUS mesaj alanı", { exact: true });
    const menu = page.getByTitle("Menü", { exact: true });
    const bounds = async selector => {
      const box = await page.locator(selector).boundingBox();
      const { width, height } = page.viewportSize();
      assert.ok(box && box.x >= -1 && box.y >= -1 && box.x + box.width <= width + 1 &&
        box.y + box.height <= height + 1, selector + " " + width + "x" + height + " " + JSON.stringify(box));
    };
    const snapshot = async name => {
      if (!process.env.NEXUS_UI_SCREENSHOTS) return;
      await page.evaluate(() => Promise.all([...document.images].filter(img => img.offsetWidth > 0).map(img => img.decode().catch(() => {}))));
      await page.screenshot({ path: "test-results/" + engine + "-" + name + ".png", scale: "css", animations: "disabled" });
    };
    await page.route("https://fonts.googleapis.com/**", route => route.abort());
    const bootstrapReads = [];
    page.on("request", request => {
      if ([base + "/api/status", base + "/api/models"].includes(request.url())) bootstrapReads.push(request.url());
    });
    await page.route(base + "/", renderHome);
    await page.route("https://example.supabase.co/**", route => route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: route.request().url().includes("/auth/v1/user") ? user : [],
    }));
    await page.route(base + "/api/status", route => route.fulfill({ json: {
      model: "auto", provider: "OPENROUTER", configured: true, accountId: user.id, plan: "pro",
    }}));
    // Layout fixture only: no active server-owned generation.
    await page.route(base + "/api/chat/turns", route => {
      assert.equal(route.request().method(),"GET");
      return route.fulfill({json:{job:null,chat:null}});
    });
    const models = [
      { id: "google/gemini:free", name: "Gemini Flash", free: true, available: true, vision: true },
      { id: "anthropic/claude", name: "Claude Haiku", free: false, available: false },
      { id: "example/long:free", name: "Model" + "A".repeat(100), free: true, available: true },
    ];
    await page.route(base + "/api/models", route => route.fulfill({ json: { models, total: models.length } }));
    const manifest = await (await context.request.get(base + "/manifest.webmanifest")).json();
    assert.equal(manifest.display, "standalone");
    assert.equal(manifest.start_url, "/");

    await page.goto(base + manifest.start_url, { waitUntil: "domcontentloaded" });
    await skip.waitFor();
    await bounds(".nexus-startup-skip");
    assert.ok(await dialog.locator("video").evaluate(el => el.muted && el.playsInline));
    await page.waitForFunction(() => ["playing", "fallback"].includes(document.querySelector(".nexus-startup-intro").dataset.intro));
    console.log("OK", engine, "standalone startup:", await dialog.getAttribute("data-intro"));
    // WebKit can wait for animation stability beyond the short fallback lifetime.
    if(engine==="webkit")await skip.press("Enter");
    else await skip.click();
    await dialog.waitFor({ state: "hidden" });
    await input.waitFor();
    await page.locator(".topbar").getByRole("button",{name:"English",exact:true}).click();
    await page.getByRole("textbox",{name:"NEXUS message field",exact:true}).waitFor();
    await page.locator(".topbar").getByRole("button",{name:"Türkçe",exact:true}).click();
    await input.waitFor();
    await snapshot("home");

    const hide = () => page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
      document.dispatchEvent(new Event("visibilitychange"));
      window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
    });
    const show = () => page.evaluate(() => {
      delete document.visibilityState;
      document.dispatchEvent(new Event("visibilitychange"));
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    });
    const background = async () => {
      await hide();
      const start = await page.evaluate(() => performance.now());
      await page.waitForFunction(t => performance.now() - t > 1050, start, { polling: 100 });
    };
    await hide();
    await show();
    assert.equal(await dialog.isVisible(), false, "brief switch must not replay");
    await input.focus();
    await background();
    await show();
    assert.equal(await dialog.isVisible(), false, "resume must preserve the active editor");
    assert.ok(await input.evaluate(el => document.activeElement === el));
    await input.blur();
    await background();
    await show();
    assert.equal(await dialog.isVisible(), false, "long return must not replay even outside the editor");
    await show();
    assert.equal(await dialog.isVisible(), false, "duplicate pageshow must not replay");
    assert.equal(await dialog.locator("video").getAttribute("src"), null);
    await page.reload();
    await input.waitFor();
    assert.equal(await dialog.getAttribute("data-intro"), null, "standalone reload must not start media");

    // Fresh, anonymous sessions exercise first-entry behavior without the workspace cookie.
    const denied = await browser.newPage(iphone);
    await denied.route("**/nexus-intro.mp4*", route => route.abort());
    await denied.addInitScript(() => {
      HTMLVideoElement.prototype.play = () => Promise.reject(new DOMException("Autoplay denied", "NotAllowedError"));
    });
    await denied.goto(base + "/welcome", { waitUntil: "domcontentloaded" });
    await denied.locator('.nexus-startup-intro[open][data-intro="fallback"]').waitFor();
    await denied.locator(".nexus-startup-intro").waitFor({ state: "hidden" });
    await denied.close();

    const motion = await browser.newPage(iphone);
    await motion.goto(base + "/welcome", { waitUntil: "domcontentloaded" });
    await motion.locator(".nexus-startup-intro[open]").waitFor();
    await motion.emulateMedia({ reducedMotion: "reduce" });
    await motion.locator(".nexus-startup-intro").waitFor({ state: "hidden" });
    await motion.close();

    const reduced = await browser.newPage({ ...iphone, reducedMotion: "reduce" });
    await reduced.goto(base + "/welcome");
    await reduced.getByRole("heading", { name: "Öğrenmeden inovasyona." }).waitFor();
    assert.equal(await reduced.locator(".nexus-startup-intro").getAttribute("data-intro"), null, "reduced motion must skip startup");
    await reduced.close();
    await page.emulateMedia({ reducedMotion: "reduce" });
    console.log("OK", engine, "skip, short/long return, duplicate events, reload, denied autoplay and reduced motion");

    for (const [width, height] of [[390, 844], [390, 664], [320, 568], [820, 740], [844, 390], [1280, 740]]) {
      await page.setViewportSize({ width, height });
      await page.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h &&
        document.querySelector(".nexus-app").clientHeight === h, [width, height]);
      for (const selector of [".composer-box", ".composer-send", ".model-switcher-btn"]) await bounds(selector);
      // The welcome content can scroll in a short landscape or keyboard viewport.
      // Its controls must remain visible and reachable without horizontal overflow.
      await page.locator(".welcome-panel").waitFor({state:"visible"});
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      if (width <= 820) {
        await bounds(".nexus-mobile-nav");
        const prompts=page.locator(".welcome-panel .prompt-grid");
        assert.equal(await prompts.getByRole("button").count(),3);
        for(const button of await prompts.getByRole("button").all()){
          await button.scrollIntoViewIfNeeded();
          assert.equal(await button.isVisible(),true);
        }
        assert.ok(await prompts.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
        assert.equal(await page.locator(".nexus-action-chips").count(),0);
      }
      if (width === 1280 || width === 844) await snapshot("home-" + width);
    }
    await page.setViewportSize(iphone.screen);
    await page.waitForFunction(() => innerWidth === 390 && document.querySelector(".nexus-app").clientHeight === 844);
    const areas=page.getByRole("group",{name:"Çalışma alanı seçimi"});
    await areas.getByRole("button",{name:"Çalışma",exact:true}).click();
    await page.getByRole("heading",{name:"Öğren. Araştır. Üret.",exact:true}).waitFor();
    assert.equal(await page.locator(".welcome-panel .prompt-grid button").count(),3);
    assert.equal(await page.getByRole("button",{name:/Dosya ekle/}).count(),1);
    assert.equal(await page.getByRole("button",{name:/Tam ekran eller serbest/}).count(),0);
    await bounds(".composer-box");
    await bounds(".composer-send");
    await areas.getByRole("button",{name:"Sohbet",exact:true}).click();
    await page.getByRole("heading",{name:"Sohbet edelim.",exact:true}).waitFor();
    assert.equal(await page.getByRole("button",{name:/Dosya ekle/}).count(),0);
    assert.equal(await page.getByRole("button",{name:/Tam ekran eller serbest/}).count(),1);
    await page.locator(".model-switcher-btn").click();
    await bounds("#nexus-model-picker");
    await snapshot("models");
    const search = page.getByLabel("Model ara", { exact: true });
    await search.fill("aaaa");
    await page.getByRole("button", { name: "Aramayı sıfırla" }).click();
    assert.equal(await search.inputValue(), "");
    await page.getByRole("button", { name: /ModelAAAA/ }).click();
    await bounds(".model-switcher-btn");
    await bounds('.topbar [title="Sohbeti dışa aktar"]');

    // Draft changes do not restart the account subscription or reset the model.
    const readsBeforeDraft = bootstrapReads.length;
    assert.ok(readsBeforeDraft >= 2);
    await input.fill("Deneme");
    await input.press("End");
    await input.press("a");
    await input.blur();
    await menu.click();
    await page.locator(".sidebar.mobile-open").waitFor();
    await page.setViewportSize({width: 1024, height: 768});
    await page.locator(".sidebar.mobile-open").waitFor({state:"detached"});
    await page.setViewportSize(iphone.screen);
    await menu.waitFor();
    assert.equal(await input.inputValue(), "Denemea");
    assert.match(await page.locator(".model-switcher-btn").getAttribute("aria-label"), /ModelAAAA/);
    assert.equal(bootstrapReads.length, readsBeforeDraft);
    await input.fill("");
    await input.blur();
    console.log("OK draft and selected model survive drawer resize without session reload");
    await menu.click();
    await page.locator(".sidebar.mobile-open").waitFor();
    await page.getByRole("button", { name: /^Asistanlar/ }).click();
    await page.locator(".gem-select").first().waitFor();
    await snapshot("drawer");
    await page.keyboard.press("Escape");
    await page.locator(".sidebar.mobile-open").waitFor({ state: "detached" });
    await menu.click();
    await page.getByRole("button", { name: "Ayarlar", exact: true }).click();
    await bounds(".settings-dialog");
    assert.ok(await page.locator(".settings-nav").evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await snapshot("settings");
    for (const name of ["Hafıza", "Analitik", "Hesap ve veri", "Sistem", "Genel"]) {
      await page.locator(".settings-nav").getByRole("button", { name, exact: true }).click();
      assert.ok(await page.locator(".settings-content").evaluate(el => el.scrollWidth <= el.clientWidth + 1), name);
    }
    await page.getByRole("button", { name: "Açık", exact: true }).click();
    await page.getByRole("button", { name: "Ayarları kapat" }).click();
    await snapshot("light");
    await input.fill("Taslak");
    await input.focus();
    await page.evaluate(() => {
      Object.defineProperty(visualViewport, "height", { configurable: true, value: 440 });
      visualViewport.dispatchEvent(new Event("resize"));
    });
    await page.locator(".nexus-app.mobile-keyboard").waitFor();
    assert.equal(await page.locator(".nexus-mobile-nav").isVisible(), false);
    await page.waitForFunction(() => document.querySelector(".nexus-app").clientHeight === 440);
    const send = await page.locator(".composer-send").boundingBox();
    await snapshot("keyboard");
    assert.ok(send.y + send.height <= 441);
    await page.evaluate(() => {
      for (const value of [430,400,425]) {
        Object.defineProperty(visualViewport, "height", { configurable: true, value });
        visualViewport.dispatchEvent(new Event("scroll"));
      }
    });
    await page.waitForFunction(() => document.querySelector(".nexus-app").clientHeight === 425);
    await bounds(".composer-send");
    await page.evaluate(() => {
      delete visualViewport.height;
      visualViewport.dispatchEvent(new Event("resize"));
    });
    await page.locator(".nexus-app.mobile-keyboard").waitFor({ state: "detached" });
    await page.locator(".nexus-mobile-nav").waitFor();
    await menu.click();
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.locator(".workspace-split:not([inert])").waitFor();
    assert.equal(await input.inputValue(), "Taslak");
    assert.deepEqual(errors, []);
    console.log("OK", engine, "iPhone 13, resize, keyboard, long model name, drawer and settings");
  } finally {
    await context.close();
  }
}
