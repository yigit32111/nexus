import test from 'node:test';
import assert from 'node:assert/strict';
import {CsvStatistics} from '../lib/core/csv-statistics.ts';
import {csvPreview} from '../lib/core/csv-preview.ts';
const calculate=(rows,delimiter=',')=>{const s=new CsvStatistics(delimiter);for(const r of rows)s.add(r);return s.report()};
const parse=r=>r.split('\n').slice(1).map(JSON.parse);
test('real numeric data and missing values',()=>{const [s]=parse(calculate([['sales'],['10'],['20'],[''],['=1+2'],[]]));assert.deepEqual(s,{sutun:1,baslik:'sales',sayisal:2,eksik:2,diger:1,toplam:30,ortalama:15,min:10,max:20})});
test('semicolon decimal comma and text values',()=>{const [s]=parse(calculate([['x'],['1,5'],['-0,5'],['0001'],['1,000,000']],';'));assert.equal(s.toplam,1);assert.equal(s.diger,2)});
test('cancellation compensated sum',()=>{const [s]=parse(calculate([['x'],['10000000000000000'],['1'],['-10000000000000000']]));assert.equal(s.toplam,1)});
test('bounded columns and header',()=>{const report=calculate([Array(512).fill('x'.repeat(1000)),Array(512).fill('2')]);assert.ok(parse(report).length<=12);assert.ok(report.length<2700)});
test('CSV statistics include data beyond truncated preview',()=>{
 const data="name,value\n"+Array.from({length:1000},(_,i)=>"row"+i+","+String(i+1)).join("\n");
 const result=csvPreview(Buffer.from(data));
 assert.match(result,/Yalnızca ilk kayıtlar/);
 assert.match(result,/"sayisal":1000,"eksik":0,"diger":0,"toplam":500500,"ortalama":500.5,"min":1,"max":1000/);
 assert.ok(result.length<8500);
});
