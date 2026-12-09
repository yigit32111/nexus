import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import {xlsxPreview} from "../lib/core/xlsx-preview.ts";
import {prepareChatAttachments} from "../lib/core/chat-attachments.ts";
const ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main",rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships",pkg="http://schemas.openxmlformats.org/package/2006/relationships";
async function fixture({cells='<c r="A1" t="s"><v>0</v></c><c r="B1"><f>1+2</f><v>3</v></c><c r="C1" t="inlineStr"><is><t>Türkçe</t></is></c>',target="worksheets/sheet1.xml",external="",extraSheets="",shared='<sst xmlns="'+ns+'"><si><t>A &amp; B</t></si></sst>'}={}){
 const z=new JSZip();
 z.file("xl/workbook.xml",'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets><sheet name="Data" sheetId="1" r:id="rId1"/>'+extraSheets+'</sheets></workbook>');
 z.file("xl/_rels/workbook.xml.rels",'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/worksheet" Target="'+target+'" '+external+'/><Relationship Id="rId2" Type="'+rel+'/sharedStrings" Target="sharedStrings.xml"/></Relationships>');
 z.file("xl/sharedStrings.xml",shared);
 z.file("xl/worksheets/sheet1.xml",'<worksheet xmlns="'+ns+'"><sheetData><row r="1">'+cells+'</row></sheetData></worksheet>');
 return z.generateAsync({type:"nodebuffer",compression:"DEFLATE"});
}
test("XLSX reads shared and inline strings and labels cached formula results",async()=>{
 const out=xlsxPreview(await fixture());
 assert.match(out,/A1: "A & B"/);assert.match(out,/B1: "3" \[formülün kayıtlı sonucu/);assert.match(out,/C1: "Türkçe"/);
 assert.match(out,/1 satır kaydı, 3 hücre kaydı, 1 formül/);
});
test("hidden sheets and incomplete previews are disclosed",async()=>{
 const cells=Array.from({length:40},(_,i)=>'<c r="A'+(i+1)+'" t="inlineStr"><is><t>'+"x".repeat(100)+'</t></is></c>').join("");
 const out=xlsxPreview(await fixture({cells,extraSheets:'<sheet name="Hidden" sheetId="2" r:id="rId9" state="hidden"/>'}));
 assert.match(out,/2 sayfa, 1 görünür sayfa incelendi; 1 sayfa incelenmedi \(1 gizli\)/);assert.doesNotMatch(out,/Önizleme 40\/40/);
});
test("external relationships and unsafe paths are rejected",async()=>{
 for(const options of [{target:"https://example.com/a",external:'TargetMode="External"'},{target:"../worksheets/sheet1.xml"}]){
  const data=await fixture(options);assert.throws(()=>xlsxPreview(data));
 }
});
test("bad shared-string references, malformed XML and oversized parts fail",async()=>{
 for(const options of [{cells:'<c r="A1" t="s"><v>100</v></c>'},{shared:'<!DOCTYPE x><sst xmlns="'+ns+'"/>'},{cells:'<c r="A1"><v>'+"a".repeat(2*1024*1024)+'</v></c>'}]){
  const data=await fixture(options);assert.throws(()=>xlsxPreview(data));
 }
});
test("chat accepts Excel attachments and rejects invalid files",async()=>{
 const type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
 const file={name:"test.xlsx",type,dataUrl:"data:"+type+";base64,"+(await fixture()).toString("base64")};
 const result=await prepareChatAttachments([file],async()=>{throw Error("Unexpected PDF");});
 assert.equal(result.ok,true);assert.match(result.extractedTexts[0],/EXCEL DOSYASI/);
 const bad=await prepareChatAttachments([{...file,dataUrl:"data:"+type+";base64,YQ=="}],async()=>"");
 assert.equal(bad.ok,false);assert.equal(bad.status,422);
});

test("worksheet summary includes numeric cells beyond preview and excludes formula caches",async()=>{
 const cells=Array.from({length:150},(_,i)=>'<c r="A'+(i+1)+'"><v>10</v></c>').join("")+'<c r="A151"><f>1+2</f><v>999</v></c>';
 const out=xlsxPreview(await fixture({cells}));
 assert.match(out,/"sutun":"A","sayisal":150,"formulHaric":1,"toplam":1500,"ortalama":10/);
 assert.doesNotMatch(out,/Önizleme 151\/151/);
});

test("repeated large shared strings do not consume preview and numeric summaries continue",async()=>{
 const cells=Array.from({length:100},(_,i)=>'<c r="A'+(i+1)+'" t="s"><v>0</v></c>').join("")+'<c r="B101"><v>42</v></c>';
 const out=xlsxPreview(await fixture({cells,shared:'<sst xmlns="'+ns+'"><si><t>'+"x".repeat(100000)+'</t></si></sst>'}));
 assert.match(out,/Önizleme 0\/101 hücre/);
 assert.match(out,/"sutun":"B","sayisal":1,"formulHaric":0,"toplam":42/);
 assert.ok(out.length<8500);
});
