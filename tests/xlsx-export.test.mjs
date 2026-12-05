import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import {createXlsx} from "../lib/workspace/xlsx.ts";

test("XLSX retains tabular text and never executes user formulas",async()=>{
 const z=await JSZip.loadAsync(await createXlsx("Başlık\t=1+1\t <&> \n@SUM(A1)\t😀\t_x0041_"));
 const s=await z.file("xl/worksheets/sheet1.xml").async("string");
 assert.match(s,/r="B1" t="inlineStr"><is><t xml:space="preserve">=1\+1/);
 assert.match(s,/Başlık/);assert.match(s,/ &lt;&amp;&gt; /);assert.match(s,/😀/);
 assert.match(s,/_x005F_x0041_/);assert.doesNotMatch(s,/<f[ >]|<hyperlink/);
 assert.match(await z.file("xl/workbook.xml").async("string"),/name="NEXUS"/);
 assert.ok(z.file("[Content_Types].xml")&&z.file("_rels/.rels")&&z.file("xl/_rels/workbook.xml.rels"));
});
test("XLSX guards explicit limits and escapes invalid XML control characters",async()=>{
 await assert.rejects(createXlsx(Array(501).fill("a").join("\n")),/limits/);
 await assert.rejects(createXlsx(Array(41).fill("a").join("\t")),/limits/);
 await assert.rejects(createXlsx("a".repeat(1001)),/limits/);
 const z=await JSZip.loadAsync(await createXlsx("a\u0001\r"));
 const s=await z.file("xl/worksheets/sheet1.xml").async("string");
 assert.match(s,/a_x0001__x000D_/);
 const wide=await JSZip.loadAsync(await createXlsx(Array(40).fill("a").join("\t")));
 assert.match(await wide.file("xl/worksheets/sheet1.xml").async("string"),/r="AN1"/);
});
