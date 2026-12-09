import test from "node:test";
import assert from "node:assert/strict";
import {sourceTopicScore,prepareWebSources,researchContext} from "../lib/core/integrated-web-search.ts";
test("5.4 general search prefers topic evidence over unrelated headlines",()=>{
 const relevant={title:"Güneş sistemi ve gezegenler",url:"https://example.edu/astronomy",excerpt:"Güneş sistemi Güneş, gezegenler ve küçük gökcisimlerinden oluşur. Gezegenler yıldızın çevresinde döner."};
 const unrelated={title:"Yeni siyaset haberleri",url:"https://www.bbc.com/news/example",coverage:"Yayıncının RSS haber özeti",excerpt:"Bugün yeni bir açıklama yapıldı."};
 assert.ok(sourceTopicScore("Güneş sistemi hakkında bilgi ver",relevant)>sourceTopicScore("Güneş sistemi hakkında bilgi ver",unrelated));
 const rows=prepareWebSources([unrelated,relevant],false,false,"Güneş sistemi hakkında bilgi ver");
 assert.equal(rows[0].url,relevant.url);
 assert.equal(rows.length,2);
 assert.equal(sourceTopicScore("nedir",unrelated),0);
 assert.match(researchContext([relevant]),/Çelişkili sayılarda/);
});
