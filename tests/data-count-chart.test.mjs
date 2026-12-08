import test from "node:test";
import assert from "node:assert/strict";
import {dataCountChartIntent,dataCountChartReply} from "../lib/core/data-count-chart.ts";
import {csvPreview} from "../lib/core/csv-preview.ts";
import {XlsxStatistics} from "../lib/core/xlsx-statistics.ts";
import {parseChart} from "../lib/workspace/intelligence.ts";
test("local chart only matches explicit count request",()=>{
 assert.equal(dataCountChartIntent("Sayısal veri sayısı grafiği"),true);
 assert.equal(dataCountChartIntent("grafik oluştur"),false);
 assert.equal(dataCountChartIntent("sayısal hücre sayısı grafiği ve analiz et"),false);
});
test("CSV count chart reflects all records, not preview",()=>{
 let bars=[];
 csvPreview(Buffer.from("name,value\n"+Array.from({length:1000},(_,i)=>"row"+i+","+i).join("\n")),v=>{bars=v;});
 const reply=dataCountChartReply("csv",bars);
 const block=reply.split("nexus-chart\n")[1].split("\n")[0];
 assert.deepEqual(parseChart(block)?.bars,[{label:"Sütun 1",value:0},{label:"Sütun 2",value:1000}]);
});
test("XLSX counts exclude formula and text",()=>{
 const s=new XlsxStatistics();s.add("A1","n","2",false);s.add("A2","n","3",true);s.add("A3","s","0",false);
 assert.deepEqual(s.chartBars(),[{label:"A",value:1}]);
});
test("chart values and labels are constrained",()=>{
 const bars=[{label:"bad",value:1},{label:"Sütun 1",value:-1},{label:"Sütun 2",value:Infinity},{label:"Sütun 3",value:4}];
 const reply=dataCountChartReply("csv",bars);assert.match(reply,/"label":"Sütun 3","value":4/);assert.doesNotMatch(reply,/bad/);
});
test("chart does not exceed existing renderer cap",()=>{
 const bars=Array.from({length:24},(_,i)=>({label:"İncelenen sayfa "+(1+Math.floor(i/6))+" / "+String.fromCharCode(65+i%6),value:i}));
 const reply=dataCountChartReply("xlsx",bars);assert.match(reply,/ilk 20 sütunla sınırlı/);
 assert.equal(parseChart(reply.split("nexus-chart\n")[1].split("\n")[0])?.bars.length,20);
});
