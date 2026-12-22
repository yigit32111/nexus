import assert from "node:assert/strict";

export async function checkCitationReview(page,durable){
  const initial=durable.starts;
  durable.replyWith(()=>Response.json({
    model:"fixture/flash:free",
    reply:"12 Mayıs 2025 tarihinde oran %3,5 oldu [web 1]. Ücret $10 [web 2]. Yeni ücret $20 [web 2].",
    webSources:[
      {title:"Oran raporu",url:"https://example.org/rate",excerpt:"On May 12, 2025 the reported rate was 3.5%."},
      {title:"Ücret çizelgesi",url:"https://example.com/fees",excerpt:"Latest fee is USD 20."},
    ],
  }));
  await page.locator(".composer-box textarea").fill("Raporları ve ücretleri kaynaklarıyla karşılaştır.");
  await page.getByTitle("Gönder",{exact:true}).click();
  const row=page.locator(".message-row.assistant").last();
  const panel=row.locator(".web-source-panel");
  await panel.filter({hasText:"Ücret çizelgesi"}).waitFor();
  const button=name=>panel.getByRole("button",{name,exact:true});
  await panel.locator("summary").click();
  await button("Atıflar (3)").click();
  await panel.getByText("2025-05-12",{exact:true}).waitFor();
  assert.equal(await panel.locator("li a").count(),1);
  assert.equal(await panel.locator("li a").getAttribute("href"),"https://example.org/rate");
  await button("Sonraki ifade").click();
  await panel.getByText("Alıntıda bulunamadı",{exact:true}).waitFor();
  assert.equal(await panel.locator("li a").getAttribute("href"),"https://example.com/fees");
  await button("Sonraki ifade").click();
  await panel.getByText("Alıntıda geçiyor [2]",{exact:true}).waitFor();
  assert.equal(await button("Sonraki ifade").isDisabled(),true);
  await page.setViewportSize({width:320,height:740});
  await button("Kontrol et (1)").click();
  await panel.getByText("Ücret $10",{exact:true}).waitFor();
  assert.equal(await panel.locator("li a").innerText(),"[2] Ücret çizelgesi");
  assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+2));
  await button("Tüm kaynaklar").click();
  assert.equal(await panel.locator("li a").count(),2);
  await panel.locator("summary").click();
  await page.setViewportSize({width:1280,height:740});
  await page.locator(".topbar").getByRole("button",{name:"English",exact:true}).click();
  await row.locator(".message-content").getByText("Source 1",{exact:true}).waitFor();
  await page.getByRole("button",{name:"Find in this chat"}).click();
  const find=page.locator(".conversation-find");
  await find.getByRole("textbox").fill("Source 2");
  assert.equal(await find.getByRole("status").innerText(),"1 / 2");
  await find.getByRole("textbox").fill("Ücret çizelgesi");
  assert.equal(await find.getByRole("status").innerText(),"No matches");
  await find.getByTitle("Close search").click();
  await page.locator(".topbar").getByRole("button",{name:"Türkçe",exact:true}).click();
  await row.locator(".message-content").getByText("Kaynak 1",{exact:true}).waitFor();
  assert.equal(durable.starts,initial+1);
  console.log("OK citation review maps values and excerpts, filters missing amounts at 320px without a second request");
}
