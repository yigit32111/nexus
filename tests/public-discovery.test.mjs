import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("public sitemap exposes only product information, never account or shared conversation paths",()=>{
 const urls=[...read("public/sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
 assert.deepEqual(urls,["welcome","plans","help"].map(p=>"https://nexus-ifn5.onrender.com/"+p));
 const robots=read("public/robots.txt");
 assert.match(robots,/Disallow: \/\n/);
 assert.match(robots,/Sitemap: https:\/\/nexus-ifn5\.onrender\.com\/sitemap\.xml/);
 for(const p of ["welcome","plans","help"])assert.ok(robots.includes("Allow: /"+p+"$"));
 assert.doesNotMatch(robots,/Allow: \/(?:admin|api|share|workspace|dashboard)/);
});
test("discovery endpoints bypass session refresh, not private account routes",()=>{
 const source=read("utils/supabase/middleware.ts");
 assert.match(source,/\["\/robots\.txt","\/sitemap\.xml","\/api\/mcp"/);
 assert.match(source,/X-Robots-Tag","noindex, nofollow"/);
 assert.match(read("app/welcome/page.tsx"),/canonical:"https:\/\/nexus-ifn5\.onrender\.com\/welcome"/);
});
