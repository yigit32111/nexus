import test from "node:test";
import assert from "node:assert/strict";
import {XlsxStatistics} from "../lib/core/xlsx-statistics.ts";
const run=(cells)=>{const stats=new XlsxStatistics();for(const c of cells)stats.add(...c);return stats.report();};
const read=s=>s.split("\n").slice(1).map(JSON.parse);
test("numeric cells summarized without formulas and text",()=>{
 const [a]=read(run([["A1","n","10",false],["A2","n","20",false],["A3","n","999",true],["A4","s","0",false]]));
 assert.deepEqual(a,{sutun:"A",sayisal:2,formulHaric:1,toplam:30,ortalama:15,min:10,max:20});
});
test("scientific and signed decimals",()=>{
 const [a]=read(run([["A1","n","1e2",false],["A2","n","-.5",false]]));assert.equal(a.toplam,99.5);
});
test("nonfinite and nonnumeric values skipped",()=>{
 const [a]=read(run([["A1","n","Infinity",false],["A2","n","",false],["A3","b","1",false]]));assert.equal(a.sayisal,0);
});
test("duplicate cells rejected",()=>assert.throws(()=>run([["A1","n","1",false],["A1","n","2",false]])));
test("column report bounded",()=>{
 const result=run(Array.from({length:26},(_,i)=>[String.fromCharCode(65+i)+"1","n","10",false]));
 assert.match(result,/diğer sütunlar özetlenmedi/);assert.ok(read(result).length<=6);
});
