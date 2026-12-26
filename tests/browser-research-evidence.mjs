import {build} from "esbuild";
import {chromium,webkit} from "playwright";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

// Compile the real panel against conflicting synthetic documents, with network disabled.
const bundle=await build({
 stdin:{resolveDir:process.cwd(),loader:"tsx",contents:`
 import {createRoot} from "react-dom/client";
 import {InterfaceLanguageProvider} from "./components/InterfaceLanguage";
 import {WebSourcePanel} from "./components/WebSourcePanel";
 import {auditWebCitations} from "./lib/core/inline-web-citations";
 const sources=[
  {title:"Report A",url:"https://example.org/a",excerpt:"Example monthly price is 15 USD."},
  {title:"Report B",url:"https://example.net/b",excerpt:"Publication. Example monthly price is 19 USD."},
  {title:"Unrelated",url:"https://example.com/c",excerpt:"No pricing."}
 ];
 const text="Example monthly price is 15 USD [web 1]";
 createRoot(document.getElementById("root")).render(<InterfaceLanguageProvider>
  <WebSourcePanel sources={sources} text={text} audit={auditWebCitations(text,sources)} quantities={null}
    onCopy={value=>document.getElementById("copy").textContent=value}/>
 </InterfaceLanguageProvider>);
 `},
 jsx:"automatic",bundle:true,platform:"browser",format:"iife",write:false,define:{"process.env.NODE_ENV":'"production"'}
});
const smokeWebkit=process.env.SMOKE_BROWSER==="webkit";
const browser=await (smokeWebkit?webkit:chromium).launch({headless:true,executablePath:smokeWebkit?undefined:process.env.CHROMIUM_EXECUTABLE_PATH});
try{
 const css=await Promise.all(["globals","nexus-chat"].map(file=>readFile(new URL("../app/"+file+".css",import.meta.url),"utf8")));
 const sdk=await readFile(new URL("../packages/research/dist/index.js",import.meta.url),"utf8");
 for(const [lang,theme,width] of [["tr","dark",320],["en","light",1024]]){
  const context=await browser.newContext({viewport:{width,height:720}});
  const page=await context.newPage();
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  page.setDefaultTimeout(8000);
  await page.route("**/*",route=>{
   const url=route.request().url();
   if(url==="https://fixture.invalid/")return route.fulfill({contentType:"text/html",body:'<div id="root"></div><output id="copy" hidden></output>'});
   if(url==="https://fixture.invalid/sdk.js")return route.fulfill({contentType:"text/javascript",body:sdk});
   return route.abort();
  });
  await page.goto("https://fixture.invalid/");
  await page.evaluate(({lang,theme})=>{
   localStorage.setItem("nexus-interface-language",lang);
   document.documentElement.dataset.theme=theme;
  },{lang,theme});
  for(const sheet of css)await page.addStyleTag({content:sheet.replace(/^@import .*$/gm,"")});
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  const summary=page.locator("summary");
  await summary.focus();await summary.press("Enter");
  const button=page.getByRole("button",{name:lang==="tr"?/Atıflar/:/Citations/});
  await button.press("Space");
  await page.getByText(lang==="tr"?"Çelişen alıntı":"Conflicting excerpt",{exact:true}).waitFor();
  assert.deepEqual(await page.locator("li a").allTextContents(),["[1] Report A","[2] Report B"]);
  assert.ok(await page.locator("details").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await page.locator(".web-source-copy").press("Enter");
  assert.equal(await page.locator("#copy").textContent(),"[1] Report A\nhttps://example.org/a\n\n[2] Report B\nhttps://example.net/b");
  const fingerprint=await page.evaluate(async()=>{
   const sdk=await import("/sdk.js");
   const [record]=await sdk.evidenceManifest([{title:"Report",url:"https://example.org",excerpt:"Evidence"}],"report");
   return record.contentHash;
  });
  assert.match(fingerprint,/^[0-9a-f]{64}$/);
  assert.deepEqual(errors,[]);
  await context.close();
  console.log("OK",lang,theme,width,"keyboard, conflicting excerpts, citation order, copy and browser SDK");
 }
}finally{await browser.close();}
