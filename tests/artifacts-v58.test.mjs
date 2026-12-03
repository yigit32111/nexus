import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import {artifactLimitError} from "../lib/workspace/cards.ts";
import {createDocx} from "../lib/workspace/docx.cjs";
import {createPdf} from "../lib/workspace/pdf.cjs";
import {extractPdfText} from "../lib/core/pdf-text.ts";
test("document export never silently drops excess lines",()=>{
 const rows=Array(501).fill("a").join("\n");
 for(const fmt of ["csv","xlsx","pdf","docx"])assert.match(artifactLimitError(rows,fmt),/500/);
 assert.equal(artifactLimitError(rows,"txt"),null);
 assert.equal(artifactLimitError(Array(500).fill("a").join("\n"),"docx"),null);
});

test("structured Word documents use heading and list styles, while plain exports retain markup",async()=>{
 const source="## Bölüm\r\n- İlk madde\r\n- İkinci madde\r\n```text\r\n# Kod örneği\r\n```";
 const xml=async structured=>(await JSZip.loadAsync(await createDocx(source,"NEXUS Belgesi",structured))).file("word/document.xml").async("string");
 const structured=await xml(true);
 assert.match(structured,/<w:pStyle w:val="Heading2"\/>/);
 assert.equal((structured.match(/<w:numPr>/g)??[]).length,2);
 assert.match(structured,/İkinci madde/);
 assert.match(structured,/# Kod örneği/);
 const plain=await xml(false);
 assert.doesNotMatch(plain,/<w:numPr>|<w:pStyle w:val="Heading2"\/>/);
 assert.match(plain,/## Bölüm/);
 assert.match(plain,/- İlk madde/);
});

test("structured and plain PDF exports preserve Turkish text and reject excess lines",async()=>{
 const source="## İstanbul\n- Örnek madde";
 const structured=await extractPdfText(await createPdf(source,"Başlık",true));
 assert.match(structured,/İstanbul/);
 assert.match(structured,/Örnek madde/);
 assert.doesNotMatch(structured,/## İstanbul/);
 const plain=await extractPdfText(await createPdf(source,"Başlık"));
 assert.match(plain,/## İstanbul/);
 await assert.rejects(createPdf(Array(501).fill("satır").join("\n")),/Too many document lines/);
});
test("spreadsheet and slide limits are explicit",()=>{
 assert.match(artifactLimitError(Array(41).fill("a").join("\t"),"xlsx"),/40/);
 assert.match(artifactLimitError("a".repeat(1001),"xlsx"),/1.000/);
 assert.match(artifactLimitError("a".repeat(18001),"pptx"),/18.000/);
 assert.equal(artifactLimitError("a".repeat(18000),"pptx"),null);
});
