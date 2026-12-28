// Run against the disposable production fixture with no user session.
import { chromium, firefox, webkit } from "playwright";
import assert from "node:assert/strict";

const origin = "http://127.0.0.1:3001";
const sizes = [[320,568],[375,812],[390,844],[430,932],[768,1024],[1024,768],[1366,768],[1440,900],[1920,1080],[2560,1440]];
const pages = ["/", "/welcome", "/login", "/reset-password", "/help", "/plans", "/workspace", "/dashboard", "/admin", "/admin/support", "/admin/floorplan", "/studio/images"];
const failures = [];
for (const engine of [chromium, firefox, webkit]) {
  const browser = await engine.launch();
  try {
    const context = await browser.newContext({serviceWorkers:"block"});
    await context.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await context.addInitScript(() => {
      window.metrics = {cls:0};
      for (const type of ["largest-contentful-paint","layout-shift"]) {
        if (!PerformanceObserver.supportedEntryTypes.includes(type)) continue;
        new PerformanceObserver(list => {
          for (const e of list.getEntries()) {
            if (type === "largest-contentful-paint") window.metrics.lcp = e.startTime;
            else if (!e.hadRecentInput) window.metrics.cls += e.value;
          }
        }).observe({type,buffered:true});
      }
    });
    for (const path of pages) {
      const page = await context.newPage();
      page.on("pageerror", error => failures.push([engine.name(),path,error.name]));
      await page.setViewportSize({width:1366,height:768});
      const response = await page.goto(origin+path);
      await page.waitForTimeout(500);
      console.log(engine.name(),path,response.status(),new URL(page.url()).pathname,await page.evaluate(()=>({
        ...window.metrics, fcp:performance.getEntriesByName("first-contentful-paint")[0]?.startTime
      })));
      if (response.status()>=500) failures.push([engine.name(),path,response.status()]);
      for (const [width,height] of sizes) {
        await page.setViewportSize({width,height});
        await page.waitForTimeout(100);
        const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
        if (overflow>2) failures.push([engine.name(),path,width,height,overflow]);
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
assert.deepEqual(failures,[]);
