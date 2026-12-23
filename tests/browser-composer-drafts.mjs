import assert from "node:assert/strict";

export async function checkComposerDrafts(browser,base,{cookie,user,renderHome}){
  const context=await browser.newContext({viewport:{width:1280,height:740},reducedMotion:"reduce",serviceWorkers:"block"});
  let release;
  const gate=new Promise(resolve=>{release=resolve});
  try{
    await context.addCookies([cookie]);
    const page=await context.newPage();
    page.setDefaultTimeout(10000);
    const rows=["Alfa","Beta","Proje"].map((title,index)=>({
      id:"draft-"+index,user_id:user.id,title,archived:false,updated_at:"2026-01-0"+(3-index)+"T00:00:00Z",
      messages:[{role:"user",content:"Soru "+index,id:"u"+index,createdAt:1,workspaceArea:index===2?"work":"chat"}],
    }));
    const key="nexus_composer_v1_"+user.id;
    const stored=()=>page.evaluate(key=>sessionStorage.getItem(key),key);
    const dispatched=[];
    const remoteWrites=[];
    await page.route(url=>url.origin===new URL(base).origin&&url.pathname==="/",renderHome);
    await page.route(base+"/api/**",async route=>{
      const request=route.request();
      if(request.method()==="POST"){
        dispatched.push(request.postData());
        await gate;
        return route.fulfill({status:409,json:{error:"Deneme reddedildi"}});
      }
      return route.fulfill({json:{job:null,chat:null,accountId:user.id,models:[],model:"auto",configured:true,plan:"free"}});
    });
    await page.route("https://example.supabase.co/**",route=>{
      const request=route.request();
      const url=new URL(request.url());
      if(request.method()!=="GET")remoteWrites.push(request.postData());
      const json=url.pathname.endsWith("/auth/v1/user")?user:url.pathname.endsWith("/nexus_chats")?rows:
        url.pathname.endsWith("/nexus_user_settings")?{prefs:{chatSpendingPreference:"capped"}}:[];
      return route.fulfill({json});
    });
    const input=page.locator(".composer-box textarea");
    const select=title=>page.locator(".chat-select").getByText(title,{exact:true}).click();
    const mode=name=>page.getByRole("group",{name:"Çalışma alanı seçimi"}).getByRole("button",{name,exact:true}).click();
    const filter=page.locator(".history-draft-filter");
    const first="  Özel taslak A\nİkinci satır 🧭  ", second="Özel taslak B";
    await page.goto(base+"/");
    await input.fill(first);
    await filter.click();
    assert.equal(await page.locator(".chat-select").count(),1);
    assert.doesNotMatch(await page.locator(".chat-list").innerText(),/Özel taslak/);
    await filter.click();
    await select("Beta");
    assert.equal(await input.inputValue(),"");
    await input.fill(second);
    await page.reload();
    await input.waitFor();
    assert.equal(await input.inputValue(),second);
    await select("Alfa");
    assert.equal(await input.inputValue(),first);
    const row=page.locator(".message-row.user").first();
    await row.hover();
    await row.getByTitle("Düzenle",{exact:true}).click();
    await input.fill("Bir düzenleme");
    assert.doesNotMatch(await stored(),/Bir düzenleme/);
    await page.getByRole("button",{name:"Düzenlemeyi iptal et"}).click();
    assert.equal(await input.inputValue(),first);
    assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(localStorage)),/Özel taslak/);
    assert.doesNotMatch(JSON.stringify(remoteWrites),/Özel taslak/);
    assert.equal(dispatched.length,0);
    console.log("OK composer drafts survive navigation, reload and cancelled edits without leaking text");

    const submitted=page.waitForRequest(r=>r.method()==="POST"&&r.url()===base+"/api/chat/turns");
    await page.getByTitle("Gönder",{exact:true}).click();
    await submitted;
    assert.doesNotMatch(await stored(),/Özel taslak A/);
    await select("Beta");
    release();
    await page.getByText("Deneme reddedildi",{exact:true}).waitFor();
    assert.equal(await input.inputValue(),second);
    await select("Alfa");
    assert.equal(await input.inputValue(),first);
    assert.doesNotMatch(dispatched[0],/Özel taslak B/);
    console.log("OK late turn rejection restores only its originating conversation");

    await mode("Çalışma");
    await page.getByText("Soru 2",{exact:true}).waitFor();
    await input.fill("Notlar üzerinde çalış");
    await page.locator('.composer-tools input[type="file"]').setInputFiles({
      name:"private-fixture.txt",mimeType:"text/plain",buffer:Buffer.from("private-file-value"),
    });
    await page.locator(".attachment-tray").waitFor();
    await mode("Sohbet");
    await page.getByText(/Dosyalar Çalışma moduna ait/).waitFor();
    assert.doesNotMatch(await stored(),/private-fixture|private-file-value|data:/);
    await page.reload();
    await input.waitFor();
    assert.equal(await input.inputValue(),"Notlar üzerinde çalış");
    assert.equal(await page.locator(".attachment-tray").count(),0);
    await page.setViewportSize({width:320,height:740});
    const send=page.getByTitle("Gönder",{exact:true});
    assert.ok(await send.isDisabled());
    await input.press("Enter");
    const skip=page.getByRole("button",{name:"Dosyasız devam et"});
    await skip.waitFor();
    assert.ok(await page.locator(".composer-zone").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await skip.click();
    assert.ok(await send.isEnabled());
    page.once("dialog",d=>d.accept());
    await page.getByRole("button",{name:"Metni temizle"}).click();
    assert.equal(await input.inputValue(),"");
    assert.doesNotMatch(await stored(),/Notlar üzerinde çalış/);
    assert.equal(dispatched.length,1);
    console.log("OK tab restores text only, requires an explicit attachment decision and clears a single draft");

    await page.setViewportSize({width:1280,height:740});
    await mode("Sohbet");
    assert.equal(await input.inputValue(),first);
    await page.evaluate(()=>{
      const channel=new BroadcastChannel("sb-example-auth-token");
      channel.postMessage({event:"SIGNED_OUT",session:null});
      channel.close();
    });
    await page.waitForURL(base+"/login");
    assert.equal(await stored(),null);
    console.log("OK sign-out clears unsent composer drafts");
  }finally{release();await context.close()}
}
