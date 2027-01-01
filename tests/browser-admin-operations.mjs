import {checkAdminOverview} from "./browser-admin-dashboard.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { build } from "esbuild";
import { chromium, webkit } from "playwright";

const result = await build({
  stdin: { resolveDir:process.cwd(), loader:"tsx", contents:`
    import {createRoot} from "react-dom/client";
    import PersonalUsage from "./components/PersonalUsage";
    import {OperationsReport} from "./components/OperationsReport";
    import {parseOperations} from "./lib/core/admin-operations";
    const hasData=location.hash==="#active";
    const data=parseOperations({ knowledge:{pending:10,ready:0,quarantined:0},
      enabled:true,accepting:true,disabled:[],cache:true,overdue:hasData?2:0,
      events:hasData?{connect:{ok:3,failed:1}}:{} });
    createRoot(document.querySelector("main")).render(<div style={{width:"100%"}}><OperationsReport {...data}
      rates={{count:13,missing:["xai","openrouter"],firstExpiry:"2027-01-28T00:00:00.000Z"}}
      cache="Onay bekliyor" available={12} total={12} accepting router="active" compression/>
      <PersonalUsage account="fixture" admin/></div>);
  ` },
  bundle:true, jsx:"automatic", write:false, outdir:"fixture",plugins:[{name:"router",setup(b){
    b.onResolve({filter:/^next\/navigation$/},()=>({path:"router",namespace:"mock"}));
    b.onLoad({filter:/.*/,namespace:"mock"},()=>({contents:"export const useRouter=()=>({refresh:()=>document.title='refreshed'});"}));
  }}], define:{"process.env.NODE_ENV":'"production"'},
});
const css=readFileSync("app/styles/workspace/welcome-admin.css","utf8");
for(const engine of [chromium,webkit]){
  const browser=await engine.launch();
  try{
    await checkAdminOverview(browser);
    for(const width of [320,1280]){
      const page=await browser.newPage({viewport:{width,height:800}});
      page.setDefaultTimeout(5000);
      let flags={enabled:true,accepting:true,disabled:[]};
      let saves=0;
      await page.route("**/*",async route=>{
        const request=route.request();
        if(new URL(request.url()).pathname==="/api/byok/admin"){
          assert.equal(request.headers()["x-nexus-chat-account"],"fixture");
          if(request.method()==="PUT"){
            const next=request.postDataJSON();
            assert.deepEqual(next.expected,flags);
            assert.deepEqual(next.disabled,["openai"]);
            saves++;
            if(width===320){
              flags={...flags,accepting:false};
              return route.fulfill({status:409,json:{code:"POLICY_CHANGED"}});
            }
            flags={...flags,disabled:next.disabled};
            return route.fulfill({json:{accountId:"fixture"}});
          }
          return route.fulfill({json:{accountId:"fixture",permitted:["openai"],flags,
            summary:{users:0,active:0,attempts:0,verified:0,rows:[]}}});
        }
        return route.fulfill({contentType:"text/html",body:
          '<!doctype html><style>*{box-sizing:border-box}'+css+'</style><main class="n51-admin"></main>'});
      });
      await page.goto("https://example.invalid/"+(width===320?"#active":""));
      await page.addStyleTag({content:result.outputFiles.find(f=>f.path.endsWith(".css")).text});
      await page.addScriptTag({content:result.outputFiles.find(f=>f.path.endsWith(".js")).text});
      await page.getByText("Onay bekliyor").waitFor();
      await page.getByText(/geçerli fiyat tavanı sayısı · 13/).waitFor();
      await page.getByText(/İlk fiyat geçerlilik sonu .*UTC/).waitFor();
      await page.getByText(/Fiyat tavanı bulunmayan sağlayıcılar · xAI, OpenRouter/).waitFor();
      if(width===320){
        await page.getByRole("status").waitFor();
        assert.equal(await page.getByRole("row").count(),5);
      }else await page.getByText(/Bu dönemde kayıtlı/).waitFor();
      await page.getByRole("button",{name:"Raporu yenile"}).press("Enter");
      await page.waitForFunction(()=>document.title==="refreshed");
      const forbidden=page.getByRole("button",{name:/Groq · Sunucu izni yok/});
      await forbidden.waitFor();
      assert.ok(await forbidden.isDisabled());
      await page.getByRole("button",{name:/OpenAI · Açık/}).press("Space");
      if(width===320){
        await page.getByText(/Ayarlar başka bir oturumda değişti/).waitFor();
        await page.getByRole("button",{name:/Yeni bağlantı izni · Kapalı/}).waitFor();
      }else{
        await page.getByText("BYOK ayarları kaydedildi.").waitFor();
        await page.getByRole("button",{name:/OpenAI · Kapalı/}).waitFor();
      }
      assert.equal(saves,1);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.getByRole("link",{name:/Bilgi havuzunu/}).press("Enter");
      await page.waitForURL("https://example.invalid/admin?view=knowledge");
      await page.close();
    }
    console.log(engine.name(),"admin operations OK");
  }finally{await browser.close();}
}
