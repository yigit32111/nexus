import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {discoverUefaClub} from "../lib/core/uefa-squad.ts";
import {productPageEvidence} from "../lib/core/official-product-search.ts";
import {buildStaticCanvasPreview} from "../lib/workspace/canvas-preview.ts";
test("UEFA literal club matching retains tournament scope and word boundaries",()=>{
 const html='<a href="/uefachampionsleague/clubs/123--juventus/">a</a><a href="/uefaeuropaleague/clubs/456--juventus/">b</a>';
 assert.equal(discoverUefaClub(html,"Juventus'un kadrosu","uefachampionsleague"),"123--juventus");
 assert.equal(discoverUefaClub(html,"Juventusunun kadrosu","uefachampionsleague"),null);
 assert.equal(discoverUefaClub(html,"Superjuventus kadrosu","uefachampionsleague"),null);
 assert.equal(discoverUefaClub(html,"Juventus kadrosu","uefaeuropaleague"),"456--juventus");
});
test("official product markers do not retain a prior regex cursor",()=>{
 const marker=/RTX \d{4}/gi;marker.lastIndex=100;
 const html="<main>RTX 5090</main>";
 assert.match(productPageEvidence(html,marker),/RTX 5090/);
 assert.equal(marker.lastIndex,100);
});
test("Canvas entities remain literal in their respective contexts",()=>{
 const preview=buildStaticCanvasPreview('<p title="&quot;&amp;&lt;">&lt;script&gt;&amp;</p><SCRIPT>blockedPreviewScript()</SCRIPT><ScRiPt type="text/javascript">blockedMixedCase()</ScRiPt>');
 assert.match(preview,/<p title="&quot;&amp;&lt;">&lt;script&gt;&amp;<\/p>/);
 assert.doesNotMatch(preview,/<script\b[^>]*>/i);
 assert.ok(!preview.includes("blockedPreviewScript")&&!preview.includes("blockedMixedCase"));
});
test("retrieval diagnostics transfer only enumerated numeric properties",()=>{
 const source=readFileSync(new URL("../lib/core/persistent-knowledge.ts",import.meta.url),"utf8");
 assert.doesNotMatch(source,/Object\.assign\(metrics,diagnostics\)/);
 assert.match(source,/metrics\.rpcRows=diagnostics\.rpcRows/);
});
