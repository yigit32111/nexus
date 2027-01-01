import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {build} from "esbuild";

export async function checkAdminOverview(browser){
  const bundle=await build({
    stdin:{resolveDir:process.cwd(),loader:"tsx",contents:`
      import {createRoot} from "react-dom/client";
      import {AdminMenu} from "./app/admin/AdminMenu";
      import {AdminOverview} from "./app/admin/AdminOverview";
      import {dailySummary,accountSummary} from "./lib/core/admin-dashboard";
      const accounts=accountSummary({free:1250,pro:50,online:43,tokens:"20300000"});
      const daily=dailySummary({global_requests:5000,global_budget_microusd:10000000,user_requests:10,user_budget_microusd:40000},
        [{requests:1802,images:15,reserved_microusd:2900000}],location.hash==="#partial"?2:1);
      createRoot(document.querySelector("main")).render(<>
        <aside className="n51-nav">
          <div className="n51-brand"><div><strong>NEXUS</strong><small>Yönetim paneli</small></div></div>
          <AdminMenu><a href="/admin" aria-current="page">Genel bakış</a>
            <a href="/admin?view=limits">Kotalar ve üyelik</a></AdminMenu>
        </aside>
        <div className="n51-main">
          <header className="n51-header admin-heading"><div><span className="n51-kicker">Yönetici</span>
            <h1>Genel bakış</h1><p>1 Ocak 2027 · Türkiye saati</p></div></header>
          <AdminOverview accounts={accounts} daily={daily} tickets={3}/>
        </div>
      </>);
    `},bundle:true,jsx:"automatic",write:false,define:{"process.env.NODE_ENV":'"production"'},
    plugins:[{name:"navigation",setup(builder){
      builder.onResolve({filter:/^next\/link$/},()=>({path:"link",namespace:"fixture"}));
      builder.onLoad({filter:/.*/,namespace:"fixture"},()=>({
        contents:'import {createElement} from "react";export default function Link({prefetch,...props}){return createElement("a",props)}',
        resolveDir:process.cwd(),
      }));
    }}],
  });
  const css=["styles/workspace/foundation","styles/workspace/welcome-admin","nexus-brand","admin/dashboard"]
    .map(path=>readFileSync("app/"+path+".css","utf8")).join("\n");
  for(const width of [320,390,768,1366]){
    const page=await browser.newPage({viewport:{width,height:860}});
    page.setDefaultTimeout(6000);
    try{
      await page.route("**/*",route=>route.fulfill({contentType:"text/html",body:
        '<!doctype html><html lang="tr"><style>'+css+'</style><main class="n51-admin admin-hub"></main></html>'}));
      await page.goto("https://example.invalid/admin"+(width===320?"#partial":""));
      await page.addScriptTag({content:bundle.outputFiles[0].text});
      await page.getByText("1.300",{exact:true}).waitFor();
      await page.getByText(/3 açık veya işlemde/).waitFor();
      if(width===320){
        await page.getByRole("status").waitFor();
        assert.equal(await page.getByText(/hak kaldı/).count(),0);
      }else await page.getByText(/3.198 hak kaldı/).waitFor();
      const nav=page.getByRole("navigation",{name:"Yönetim bölümleri"});
      if(width<=700){
        assert.equal(await nav.isVisible(),false);
        const menu=page.getByRole("button",{name:"Menü"});
        await menu.press("Enter");
        await nav.waitFor();
        await nav.getByText("Genel bakış").press("Escape");
        await nav.waitFor({state:"hidden"});
        assert.ok(await menu.evaluate(el=>el===document.activeElement));
      }else await nav.waitFor();
      for(const theme of ["dark","light"]){
        await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),theme+" "+width);
      }
      await page.getByRole("link",{name:/Kota ayrıntıları/}).press("Enter");
      await page.waitForURL("https://example.invalid/admin?view=limits");
    }finally{await page.close();}
  }
  console.log("OK admin overview, partial totals, mobile navigation, keyboard and themes");
}
