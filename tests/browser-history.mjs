import assert from "node:assert/strict";

export function historyFixture(account) {
  return {
    id: "delete-target", user_id: account, title: "Silinecek sohbet", archived: false,
    updated_at: "2020-01-01T00:00:00Z",
    messages: [
      { id: "question", role: "user", content: "Nasıl çalışır?", createdAt: 1 },
      { id: "answer", role: "assistant", content: "<think>private-marker</think>İstanbul AI atölyesi", createdAt: 2 },
      { id: "several", role: "assistant", content: "İyi **fikir** ve iyi fikir.\n\n```js\nconst local = 2026;\n```", createdAt: 3 },
      ...Array.from({ length: 16 }, (_, i) => ({ id: "next-" + i, role: "user", content: "Sıradaki adım " + i, createdAt: 3+i })),
    ],
  };
}

export async function checkHistorySearch(page, retained) {
  const search = page.getByLabel("Sohbetlerde ara", { exact: true });
  const match = page.locator(".history-excerpt mark");
  const target = page.locator(".message-row").filter({ hasText: "İstanbul AI atölyesi" });
  const latest = page.getByRole("button", { name: "En yeni mesaja dön" });
  const select = async () => {
    await search.fill("  istanbul   ai ");
    await match.waitFor();
    assert.equal(await match.innerText(), "İstanbul AI");
    assert.doesNotMatch(await page.locator(".chat-list").innerText(), /private-marker/);
    await match.click();
    await latest.waitFor();
    assert.ok(await target.evaluate(el => {
      const row = el.getBoundingClientRect();
      const region = el.closest(".conversation-scroll").getBoundingClientRect();
      return row.top >= region.top && row.bottom <= region.bottom;
    }));
  };
  await search.fill("private-marker");
  await page.locator(".empty-history").waitFor();
  await search.fill("  ");
  await page.locator(".chat-select").getByText(retained.title, { exact: true }).waitFor();
  assert.equal(await page.locator(".sidebar-search-summary").count(), 0);
  await select();
  assert.ok(await target.evaluate(el => document.activeElement === el));
  await checkFind(page);
  await latest.click();
  await latest.waitFor({ state: "hidden" });
  await page.setViewportSize({ width: 320, height: 740 });
  await page.getByTitle("Menü", { exact: true }).click();
  await page.locator(".sidebar.mobile-open").waitFor();
  await select();
  await page.locator(".sidebar.mobile-open").waitFor({ state: "detached" });
  assert.ok(await target.evaluate(el => document.activeElement === el));
  await checkFind(page,true);
  await page.setViewportSize({ width: 1280, height: 740 });
  await search.press("Escape");
  assert.equal(await search.inputValue(), "");
  await page.locator(".chat-select").getByText(retained.title, { exact: true }).click();
  await page.locator(".conversation-find").waitFor({state:"detached"});
  assert.ok(await page.evaluate(()=>!CSS.highlights?.has("nexus-find-current")));
  console.log("OK history search: hidden text, Turkish/English match, desktop and mobile message jump");
}

// The caller supplies synthetic PostgREST rows. Keep the first request pending
// until the optimistic removal is visible, then simulate a database rejection.
export async function checkChatDeletion(page, target, retained) {
  const row = title => page.locator(".chat-list-item").filter({
    has: page.getByText(title, { exact: true }),
  });
  const selected = row(target.title);
  const other = row(retained.title);
  const requests = [];
  const expected = { user: "eq." + target.user_id, id: "eq." + target.id };
  const endpoint = "**/rest/v1/nexus_chats*";
  let releaseFailure;
  const pending = new Promise(resolve => { releaseFailure = resolve; });
  let reject = true;
  async function intercept(route) {
    const request = route.request();
    if (request.method() !== "DELETE") return route.fallback();
    const query = new URL(request.url()).searchParams;
    requests.push({ user: query.get("user_id"), id: query.get("id") });
    if (reject) {
      await pending;
      return route.fulfill({ status: 409, json: { message: "Synthetic delete failure" } });
    }
    return route.fulfill({ status: 204 });
  }

  async function clickDelete(confirm) {
    await selected.hover();
    const dialog = page.waitForEvent("dialog").then(async prompt => {
      await (confirm ? prompt.accept() : prompt.dismiss());
      assert.equal(prompt.type(), "confirm");
    });
    await Promise.all([dialog, selected.getByTitle("Sil", { exact: true }).click()]);
  }

  // An acknowledged save queued behind the DELETE is a deterministic boundary
  // for counting requests. It also proves a rejected delete did not block writes.
  async function pinOtherChat(pin) {
    await other.hover();
    const [saved] = await Promise.all([
      page.waitForResponse(response => {
        const request = response.request();
        const url = new URL(response.url());
        return request.method() === "PATCH" && url.pathname === "/rest/v1/nexus_chats" &&
          url.searchParams.get("id") === "eq." + retained.id && request.postDataJSON().pinned === pin;
      }),
      other.getByTitle(pin ? "Sabitle" : "Sabitlemeyi kaldır", { exact: true }).click(),
    ]);
    assert.ok(saved.ok());
  }

  await page.route(endpoint, intercept);
  try {
    await clickDelete(false);
    assert.ok(await selected.isVisible());
    assert.equal(requests.length, 0, "cancelling must not dispatch a delete");

    await clickDelete(true);
    await selected.waitFor({ state: "detached" });
    releaseFailure();
    await selected.waitFor();
    await page.getByText(/Sohbet buluttan silinemedi/).waitFor();
    await pinOtherChat(true);
    assert.deepEqual(requests, [expected], "a failed deletion must not retry automatically");

    reject = false;
    await clickDelete(true);
    await selected.waitFor({ state: "detached" });
    await pinOtherChat(false);
    assert.deepEqual(requests, [expected, expected], "each confirmation sends one scoped DELETE");
    assert.equal(await selected.count(), 0);
    assert.ok(await other.isVisible());
    console.log("OK single chat deletion: cancellation, scoped rollback, subsequent writes and explicit retry");
  } finally {
    releaseFailure();
    await page.unroute(endpoint, intercept);
  }
}

async function checkFind(page,mobile=false){
  const toggle=page.getByRole("button",{name:"Bu sohbette ara",exact:true});
  const find=page.locator(".conversation-find");
  const input=find.getByRole("textbox");
  const count=find.getByRole("status");
  const draft=page.locator(".composer-box textarea");
  const activeText=()=>page.evaluate(()=>{
    const ranges=CSS.highlights?.get("nexus-find-current");
    if(!ranges)return document.querySelector("[data-find-current]")?.textContent;
    const range=Array.from(ranges)[0];
    const rect=range.getBoundingClientRect();
    const pane=document.querySelector(".conversation-scroll").getBoundingClientRect();
    if(rect.top+1<pane.top || rect.bottom>pane.bottom+1)return "outside viewport";
    return range.toString();
  });
  const content=await page.locator(".messages-area .message-content").allTextContents();
  await draft.fill("Taslak korunmalı");
  await toggle.click();
  await input.waitFor();
  assert.equal(await input.evaluate(el=>document.activeElement===el),true);
  await input.fill("private-marker");
  assert.equal(await count.innerText(),"Sonuç yok");
  await input.fill("iyi   fikir");
  assert.equal(await count.innerText(),"1 / 2");
  assert.match(await activeText(),/^İyi fikir/);
  await input.press("Enter");
  assert.equal(await count.innerText(),"2 / 2");
  if(await page.evaluate(()=>Boolean(CSS.highlights)))assert.equal(await activeText(),"iyi fikir");
  await input.press("Shift+Enter");
  assert.equal(await count.innerText(),"1 / 2");
  await input.fill("local = 2026;");
  assert.equal(await count.innerText(),"1 / 1");
  await input.fill("sıradaki adim");
  await find.getByTitle("Önceki eşleşme").click();
  assert.equal(await count.innerText(),"16 / 16");
  assert.match(await activeText(),/^Sıradaki adım/);
  // Wrap from the last match with bottom-follow active. Hold the native
  // scroll notification until the draft has resized the conversation.
  const latest=page.getByRole("button",{name:"En yeni mesaja dön"});
  await latest.waitFor({state:"hidden"});
  const pane=page.locator(".conversation-scroll");
  await pane.evaluate(el=>{
    const hold=event=>{if(event.target===el)event.stopImmediatePropagation()};
    document.addEventListener("scroll",hold,true);
    el.resumeScrollEvents=()=>{document.removeEventListener("scroll",hold,true);delete el.resumeScrollEvents};
  });
  try{
    await find.getByTitle("Sonraki eşleşme").click();
    assert.equal(await count.innerText(),"1 / 16");
    assert.match(await activeText(),/^Sıradaki adım/);
    assert.equal(await draft.inputValue(),"Taslak korunmalı");
    await draft.fill("");
    assert.match(await activeText(),/^Sıradaki adım/);
    assert.ok(await latest.isVisible(),"resizing the composer must preserve the selected earlier match");
  }finally{await pane.evaluate(el=>el.resumeScrollEvents())}
  assert.deepEqual(await page.locator(".messages-area .message-content").allTextContents(),content);
  assert.ok(await find.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  assert.ok(await page.locator(".topbar").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  const toolbar=page.locator(".message-row.assistant").filter({hasText:"const local"}).locator(".message-toolbar");
  assert.ok(await toolbar.evaluate(el=>{
    const bottom=el.getBoundingClientRect().bottom;
    const next=el.closest(".message-row").nextElementSibling.getBoundingClientRect().top;
    return bottom<=next && Array.from(el.querySelectorAll("button")).every(button=>button.getBoundingClientRect().bottom<=bottom+1);
  }),"wrapped action buttons must fit above the next message");
  if(mobile){
    await find.getByTitle("Aramayı kapat").click();
  }else{
    await input.press("Escape");
  }
  await find.waitFor({state:"detached"});
  assert.ok(await toggle.evaluate(el=>document.activeElement===el));
  assert.ok(await page.evaluate(()=>!CSS.highlights?.has("nexus-find")));
  if(mobile){
    await toggle.click();
    assert.equal(await input.inputValue(),"");
    await input.fill("istanbul");
  }
  console.log("OK conversation find: "+(mobile?"mobile":"desktop")+", repeated matches, formatting, code, privacy, draft and focus");
}
