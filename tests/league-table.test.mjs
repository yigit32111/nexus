import test from "node:test";
import assert from "node:assert/strict";
import {integratedResearchRequest} from "../lib/core/integrated-web-search.ts";
import {parseStanding,standingResponse} from "../lib/core/league-table.ts";
const questions=["fenerbahçe 2026/2027 sezonunda güncel olarak kaçıncı sırada","bana maçkolikten bir bilgiyi bul ve sadece kaçıncı olduğunu söyle","fenerbahçe bu sezon kaçıncı sırada"];
const user=content=>({role:"user",content});
const turns=[user(questions[0]),{role:"assistant",content:"Beşiktaş"},user(questions[1])];
test("Süper Lig: explicit season, publisher followup, fresh question",()=>{
  const results=[[turns[0]],turns,[...turns,user(questions[2])]].map(t=>integratedResearchRequest(t));
  for(const r of results){assert.equal(r.fresh,true);assert.equal(r.standing.club,"Fenerbahçe");}
  assert.equal(results[1].standing.source,"mackolik");
  assert.equal(results[1].standing.season,"2026/2027");
  assert.equal(results[2].standing.source,null);
  const date=new Date("2026-12-26");
  const table='<title>Süper Lig 2026/2027</title><tr data-team-name="Fenerbahçe"><td><span class="x__rank">4</span></td><td class="x__team"></td><td>13</td></tr>';
  const hit=parseStanding(table,results[1].standing,"mackolik",date);
  assert.equal(hit.reply,"4. sırada.");
  assert.equal(standingResponse(hit,true).headers.get("cache-control"),"no-store");
  assert.equal(parseStanding(table,results[1].standing,"mackolik",new Date("2027-09-01")),null);
  assert.equal(parseStanding(table.replace(">13<",">0<"),results[1].standing,"mackolik",date),null);
  const tff='<div>Trendyol Süper Lig 2026-2027 Sezonu Puan Cetveli</div><tr><td>3.FENERBAHÇE A.Ş.</td><td>16 8 4 4 39 15 24 28</td></tr>';
  assert.match(parseStanding(tff,results[0].standing,"tff",date).reply,/3\. sırada/);
});
test("no implicit cross-topic or private history lookup",()=>{
  for(const t of [[turns[2]],[turns[0],user("başka konu"),turns[2]],[user("Fenerbahçe Avrupa liginde kaçıncı")],[user("Beşiktaş kaçıncı sırada internete bakma")],[user("Fenerbahçe kaçıncı sırada şifrem 123")]])
    assert.ok(!integratedResearchRequest(t)?.standing);
});
