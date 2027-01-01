import assert from "node:assert/strict";
import {createDurableBrowserFixture} from "./browser-durable-fixture.mjs";
import {functionReply} from "../lib/workspace/function-reply.ts";
import {localChatResponse} from "../lib/core/local-chat-response.ts";

export async function checkInlineWork(browser,base,{cookie,user,renderHome}){
 const context=await browser.newContext({reducedMotion:"reduce",serviceWorkers:"block",viewport:{width:390,height:844}});
 try{
  await context.addCookies([cookie]);
  const page=await context.newPage();
  const rows=[],requests=[],errors=[];
  const durable=createDurableBrowserFixture(user.id,rows);
  page.on("pageerror",e=>errors.push(e.message));
  await page.route(url=>url.origin===new URL(base).origin&&url.pathname==="/",renderHome);
  await page.route("https://example.supabase.co/**",route=>{
   const path=new URL(route.request().url()).pathname;
   return route.fulfill({json:path.endsWith("/auth/v1/user")?user:path.endsWith("/nexus_chats")?rows:
    path.endsWith("/nexus_user_settings")?{prefs:{chatSpendingPreference:"capped"}}:[]});
  });
  await page.route(base+"/api/**",async route=>{
   const req=route.request();
   if(new URL(req.url()).pathname==="/api/chat/turns"){
    if(req.method()==="GET")return route.fulfill({json:durable.read()});
    if(req.method()==="POST")return route.fulfill({status:202,json:await durable.start(req.postDataJSON())});
   }
   if(req.method()==="POST")requests.push(new URL(req.url()).pathname);
   return route.fulfill({json:{accountId:user.id,models:[],model:"auto",configured:true,plan:"pro"}});
  });
  const input=page.locator(".composer-box textarea");
  const send=async (prompt,answer)=>{
   const before=durable.starts;
   durable.replyWith(body=>{
    assert.equal(body.preferences.workspaceArea,"work");
    assert.equal(body.messages.at(-1).content,prompt);
    return answer;
   });
   await input.fill(prompt);
   await page.getByTitle("Gönder",{exact:true}).click();
   await page.locator(".message-row.user").last().getByText(prompt,{exact:true}).waitFor();
   await page.getByTitle("Gönder",{exact:true}).waitFor();
   assert.equal(durable.starts,before+1);
   assert.equal(await page.locator(".nx-inline, .nexus-tool-dialog, .nx-resume").count(),0);
  };
  await page.goto(base+"/?mode=work");
  await page.getByRole("heading",{name:"Öğren. Araştır. Üret."}).waitFor();
  const prompt="y=x²+4 fonksiyonunun grafiğini çiz";
  await send(prompt,localChatResponse(functionReply(prompt),true));
  const graph=page.getByRole("img",{name:"Fonksiyon grafiği"});
  await graph.waitFor();
  assert.equal(await page.getByText("Math Studio",{exact:true}).count(),0);
  assert.equal(await page.getByText("f(x) = 4",{exact:true}).count(),1);
  assert.ok(await graph.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1));
  await send("NASA hakkında derin araştırma yap",Response.json({model:"fixture/test",reply:"NASA bulgusu [web 1]",webSources:[{title:"NASA kaynağı",url:"https://www.nasa.gov/",coverage:"NASA"}]}));
  await page.locator(".web-source-panel summary").first().waitFor();
  assert.equal(await page.getByLabel("Araştırma konusu").count(),0);
  await graph.waitFor();
  await send("Bir Word belgesi hazırla",Response.json({model:"fixture/test",reply:"Belge içeriği"}));
  await input.fill("Yeni taslak");
  await page.getByRole("button",{name:"Düzenle ve indir",exact:true}).click();
  assert.equal(await page.getByLabel("Dosya içeriği").inputValue(),"Belge içeriği");
  assert.equal(await input.inputValue(),"Yeni taslak");
  assert.equal(await page.locator(".nx-inline-head").count(),0);
  assert.equal(new URL(page.url()).searchParams.get("mode"),"work");
  assert.deepEqual(requests,[]);
  assert.deepEqual(errors,[]);
  console.log("OK inline Work graph, durable research, sources and export without a tool menu or duplicate requests");
 }finally{await context.close();}
}
