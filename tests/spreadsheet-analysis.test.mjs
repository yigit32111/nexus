import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import {analyzeSheet,appendSheetAggregate,sheetRows,csvToSheetText} from "../lib/workspace/spreadsheet-analysis.ts";
import {createXlsx} from "../lib/workspace/xlsx.ts";
const sample="Kod\tPuan\n001\t80\n002\t100";
test("summaries count only actual numeric literals, preserving identifier text",()=>{
 const result=analyzeSheet(sample);
 assert.deepEqual(result.rows[1],[{kind:"text",value:"001"},{kind:"number",value:80}]);
 assert.deepEqual(result.summaries[1],{column:"B",label:"Puan",count:2,sum:180,average:90,min:80,max:100});
 assert.equal(result.summaries[0].count,0);
 assert.equal(analyzeSheet("ID\n1234567890123456").rows[1][0].kind,"text");
});
test("only same-column backward aggregate ranges are accepted",()=>{
 const input="A\tB\n2\t4\n3\t6\n=SUM(A2:A3)\t=AVERAGE(B2:B3)\n=SUM(A2:A5)\t=WEBSERVICE(\"https://example.com\")\n=SUM(B2:B3)\t=COUNT(B2:B4)";
 const result=analyzeSheet(input);
 assert.deepEqual(result.rows[3],[{kind:"formula",formula:"SUM(A2:A3)",value:5},{kind:"formula",formula:"AVERAGE(B2:B3)",value:5}]);
 assert.equal(result.rows[4][0].kind,"text");assert.equal(result.rows[4][1].kind,"text");
 assert.equal(result.rows[5][0].kind,"text");assert.equal(result.rows[5][1].value,3);
 assert.equal(result.blockedFormulas,3);assert.equal(result.formulaCount,3);
});
test("aggregate append preserves row references and does not duplicate totals",()=>{
 const sum=appendSheetAggregate(sample+"\n","SUM");assert.ok(sum.endsWith("SUM\t=SUM(B2:B4)"));
 assert.equal(analyzeSheet(sum).rows.at(-1)[1].value,180);
 assert.equal(appendSheetAggregate(sum,"SUM"),null);
 assert.equal(appendSheetAggregate("A\n=HYPERLINK(\"x\")","SUM"),null);
 assert.equal(appendSheetAggregate("A\ntext","COUNT"),null);
 assert.equal(sheetRows("x".repeat(24001)),null);
 assert.equal(sheetRows(Array(501).fill("a").join("\n")),null);
});
test("actual XLSX remains text-only by default and writes only allowed numeric formulas when opted in",async()=>{
 const source=sample+"\nTotal\t=SUM(B2:B3)\nBlocked\t=HYPERLINK(\"https://example.com\")";
 const plain=await JSZip.loadAsync(await createXlsx(source));
 const plainXml=await plain.file("xl/worksheets/sheet1.xml").async("string");
 assert.doesNotMatch(plainXml,/<f>/);assert.match(plainXml,/r="B2" t="inlineStr"/);
 const typed=await JSZip.loadAsync(await createXlsx(source,true));
 const xml=await typed.file("xl/worksheets/sheet1.xml").async("string");
 assert.match(xml,/<c r="B2"><v>80<\/v><\/c>/);
 assert.match(xml,/<c r="B4"><f>SUM\(B2:B3\)<\/f><v>180<\/v><\/c>/);
 assert.match(xml,/r="B5" t="inlineStr"/);
 assert.match(xml,/r="A2" t="inlineStr"/);
 assert.equal((xml.match(/<f>/g)||[]).length,1);
 assert.match(xml,/state="frozen"/);assert.ok(typed.file("xl/styles.xml"));
 assert.ok(!Object.keys(typed.files).some(name=>/externalLinks|vbaProject/.test(name)));
});

test("CSV import preserves commas and doubled quotes, rejects unsupported cells",()=>{
 assert.equal(csvToSheetText('\uFEFFName,Score\r\n"Smith, A",8\r\n"Say ""hi""",9\r\n'),'Name\tScore\nSmith, A\t8\nSay "hi"\t9');
 for(const bad of ['a,b\n"multi\nline",2','a,b\n"bad\tcell",2','a,b\n"unclosed','a,b\n"x"y,2'])assert.equal(csvToSheetText(bad),null);
});
