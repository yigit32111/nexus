import test from "node:test";
import assert from "node:assert/strict";
import {analyzeSheet} from "../lib/workspace/spreadsheet-analysis.ts";
import {buildSheetSeries,chartPage,chartDomain,chartPosition,CHART_PAGE_SIZE} from "../lib/workspace/sheet-dashboard.ts";
const sample=analyzeSheet("Name\tValue\nA one\t-10\nB\t20\nA two\t30\nA blank\t\nA formula\t=SUM(B2:B4)\nC\t0");
test("series excludes nonnumeric and formula values and preserves real row identity",()=>{
 const s=buildSheetSeries(sample,1,0);
 assert.deepEqual(s.points.map(p=>[p.row,p.value]),[[2,-10],[3,20],[4,30],[7,0]]);
 assert.equal(s.missing,1);assert.equal(s.formulaRows,1);assert.equal(s.filtered,0);
 assert.deepEqual([s.count,s.sum,s.average,s.median,s.min,s.max],[4,40,10,10,-10,30]);
});
test("filtering updates statistics and sort is deterministic, without changing source data",()=>{
 const s=buildSheetSeries(sample,1,0,"a ","descending");
 assert.deepEqual(s.points.map(p=>p.label),["A two","A one"]);
 assert.deepEqual([s.count,s.sum,s.average,s.median,s.filtered],[2,20,10,10,2]);
 assert.equal(s.missing,1);assert.equal(s.formulaRows,1);
 assert.equal(buildSheetSeries(sample,1,0,"not found").median,null);
 assert.equal(buildSheetSeries(sample,1,-1).points[0].label,"2");
 assert.equal(buildSheetSeries(sample,4,0),null);
 assert.equal(buildSheetSeries(sample,1,9),null);
});
test("chart pages never discard points and stale page indices are clamped",()=>{
 const points=Array.from({length:CHART_PAGE_SIZE*2+1},(_,i)=>({row:i+2,label:String(i),value:i}));
 assert.deepEqual([chartPage(points,0).points.length,chartPage(points,1).points.length,chartPage(points,2).points.length],[40,40,1]);
 assert.equal(chartPage(points,999).page,2);
 assert.equal(chartPage([],8).page,0);
});
test("signed chart domains include zero and handle constant or all-negative data",()=>{
 const d=chartDomain(-10,30);assert.deepEqual(d,{low:-10,high:30});
 assert.equal(chartPosition(-10,d),0);assert.equal(chartPosition(0,d),.25);assert.equal(chartPosition(30,d),1);
 assert.deepEqual(chartDomain(-20,-2),{low:-20,high:0});
 assert.deepEqual(chartDomain(5,5),{low:0,high:5});
 assert.deepEqual(chartDomain(0,0),{low:0,high:1});
});
