import assert from "node:assert/strict";

export function historyFixture(account) {
  return {
    id: "delete-target", user_id: account, title: "Silinecek sohbet", archived: false,
    updated_at: "2020-01-01T00:00:00Z",
    messages: [
      { id: "question", role: "user", content: "Nasıl çalışır?", createdAt: 1 },
      { id: "answer", role: "assistant", content: "<think>private-marker</think>İstanbul AI atölyesi", createdAt: 2 },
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
  await latest.click();
  await latest.waitFor({ state: "hidden" });
  await page.setViewportSize({ width: 320, height: 740 });
  await page.getByTitle("Menü", { exact: true }).click();
  await page.locator(".sidebar.mobile-open").waitFor();
  await select();
  await page.locator(".sidebar.mobile-open").waitFor({ state: "detached" });
  assert.ok(await target.evaluate(el => document.activeElement === el));
  await page.setViewportSize({ width: 1280, height: 740 });
  await search.press("Escape");
  assert.equal(await search.inputValue(), "");
  await page.locator(".chat-select").getByText(retained.title, { exact: true }).click();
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
