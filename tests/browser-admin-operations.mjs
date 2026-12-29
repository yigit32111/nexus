import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { build } from "esbuild";
import { chromium, webkit } from "playwright";

const result = await build({
  stdin: { resolveDir:process.cwd(), loader:"tsx", contents:`
    import {createRoot} from "react-dom/client";
    import {OperationsReport} from "./components/OperationsReport";
    import {parseOperations} from "./lib/core/admin-operations";
    const hasData=location.hash==="#active";
    const data=parseOperations({ knowledge:{pending:10,ready:0,quarantined:0},
      enabled:true,accepting:true,disabled:[],cache:true,overdue:hasData?2:0,
      events:hasData?{connect:{ok:3,failed:1}}:{} });
    createRoot(document.querySelector("main")).render(<OperationsReport {...data}
      cache="Onay bekliyor" available={12} total={12} accepting router="active" compression/>);
  ` },
  bundle:true, jsx:"automatic", write:false, define:{"process.env.NODE_ENV":'"production"'},
});
const css=readFileSync("app/styles/workspace/welcome-admin.css","utf8");
for(const engine of [chromium,webkit]){
  const browser=await engine.launch();
  try{
    for(const width of [320,1280]){
      const page=await browser.newPage({viewport:{width,height:800}});
      page.setDefaultTimeout(5000);
      await page.route("**/*",route=>route.fulfill({contentType:"text/html",body:
        '<!doctype html><style>*{box-sizing:border-box}'+css+'</style><main class="n51-admin"></main>'}));
      await page.goto("https://example.invalid/"+(width===320?"#active":""));
      await page.addScriptTag({content:result.outputFiles[0].text});
      await page.getByText("Onay bekliyor").waitFor();
      if(width===320){
        await page.getByRole("status").waitFor();
        assert.equal(await page.getByRole("row").count(),5);
      }else await page.getByText(/Bu dönemde kayıtlı/).waitFor();
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.getByRole("link",{name:/Bilgi havuzunu/}).press("Enter");
      await page.waitForURL("**/#knowledge");
      await page.close();
    }
    console.log(engine.name(),"admin operations OK");
  }finally{await browser.close();}
}
