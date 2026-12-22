import assert from "node:assert/strict";

// Use a separate account fixture so a failed insert can survive a fresh session
// without sharing any rows, preferences or timers with the main browser suite.
export async function checkBackup(browser, base, {cookie, user, renderHome}) {
  const context = await browser.newContext({
    viewport: {width: 390, height: 820}, reducedMotion: "reduce", serviceWorkers: "block",
  });
  try {
    await context.addCookies([cookie]);
    const page = await context.newPage();
    const existing = {id:"keep", user_id:user.id, title:"Edited", updated_at:"2026-01-01T00:00:00Z",
      messages:[{id:"m", role:"user", content:"existing", createdAt:1}]};
    const rows = [existing];
    const writes = [];
    let offline = true;
    await page.route(base + "/", renderHome);
    await page.route(base + "/api/**", route => route.fulfill({json:{accountId:user.id,models:[]}}));
    await page.route("https://example.supabase.co/**", route => {
      const req = route.request();
      const url = new URL(req.url());
      if (!url.pathname.endsWith("/nexus_chats")) {
        return route.fulfill({json:url.pathname.endsWith("/auth/v1/user") ? user : []});
      }
      if (req.method() === "GET") return route.fulfill({json:rows});
      const chat = req.postDataJSON();
      writes.push({method:req.method(), chat, prefer:req.headers().prefer});
      if (offline) return route.fulfill({status:400,json:{message:"fixture rejected insert"}});
      rows.push(chat);
      return route.fulfill({json:[{id:chat.id,updated_at:chat.updated_at}]});
    });
    const input = page.locator('input[accept*=".json"]');
    const account = page.getByRole("button",{name:"Hesabım",exact:true});
    const backup = {name:"old.json", mimeType:"application/json", buffer:Buffer.from(JSON.stringify({
      accountId:user.id, version:"6.5.0",
      chats:[{...existing,title:"Older"}, {...existing,id:"restored",title:"From backup",cloudVersion:existing.updated_at}],
      prefs:{appearance:{accent:"ocean",density:"compact",motion:"system"},model:"forbidden-override"},
    }))};
    const storageKey = "nexus_chats_v3_" + user.id;
    const prefsKey = "nexus_prefs_v3_" + user.id;
    const cached = () => page.evaluate(key => JSON.parse(localStorage.getItem(key) || "[]"), storageKey);
    await page.goto(base + "/");
    await account.click();
    await page.getByLabel("Görünüm ayarlarımı da geri yükle").check();
    const rejected = page.waitForResponse(r => r.status() === 400 && r.url().includes("nexus_chats"));
    await input.setInputFiles(backup);
    await rejected;
    assert.equal((await cached()).find(c=>c.id==="restored").pendingImport,true);
    const prefs = await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),prefsKey);
    assert.equal(prefs.appearance.accent,"ocean");
    assert.notEqual(prefs.model,"forbidden-override");
    offline = false;
    await page.evaluate(key=>sessionStorage.removeItem(key+"_drafts"),storageKey);
    await page.reload();
    await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)||"[]").some(
      c=>c.id==="restored" && c.cloudVersion && !c.pendingImport),storageKey);
    assert.equal(writes.length,2);
    for(const {method,chat,prefer} of writes){
      assert.equal(method,"POST");
      assert.match(prefer,/resolution=ignore-duplicates/);
      assert.equal(chat.id,"restored");
      assert.equal(chat.user_id,user.id);
    }
    await page.reload();
    await account.click();
    await input.setInputFiles(backup);
    await page.getByText(/Yedek okundu/).waitFor({state:"attached"});
    assert.equal((await cached()).filter(c=>c.id==="restored").length,1);
    assert.equal((await cached()).find(c=>c.id==="keep").title,"Edited");
    assert.equal(writes.length,2);
    console.log("OK backup import retries a failed insert after reload and preserves newer chats");
  } finally {
    await context.close();
  }
}
