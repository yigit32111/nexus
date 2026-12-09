import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import {pptxPreview} from "../lib/core/pptx-preview.ts";
import {prepareChatAttachments} from "../lib/core/chat-attachments.ts";
const p="http://schemas.openxmlformats.org/presentationml/2006/main",a="http://schemas.openxmlformats.org/drawingml/2006/main",r="http://schemas.openxmlformats.org/officeDocument/2006/relationships",pkg="http://schemas.openxmlformats.org/package/2006/relationships";
const slide=(text,hidden=false)=>'<p:sld xmlns:p="'+p+'" xmlns:a="'+a+'"'+(hidden?' show="0"':'')+'><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>'+text+'</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>';
async function fixture({count=2,hidden=false,external=false,badPath=false,badSlide=false,long=false}={}){
 const z=new JSZip();
 const ids=Array.from({length:count},(_,i)=>count-i);
 z.file("ppt/presentation.xml",'<p:presentation xmlns:p="'+p+'" xmlns:r="'+r+'"><p:sldIdLst>'+ids.map(i=>'<p:sldId id="'+(256+i)+'" r:id="rId'+i+'"/>').join("")+'</p:sldIdLst></p:presentation>');
 z.file("ppt/_rels/presentation.xml.rels",'<Relationships xmlns="'+pkg+'">'+ids.map(i=>'<Relationship Id="rId'+i+'" Type="'+r+'/slide" Target="'+(badPath?'../slide'+i+'.xml':external?'https://example.com/slide'+i+'.xml':'slides/slide'+i+'.xml')+'"'+(external?' TargetMode="External"':'')+'/>').join("")+'</Relationships>');
 for(const i of ids)z.file("ppt/slides/slide"+i+".xml",badSlide?'<!DOCTYPE x>'+slide("x"):slide(long?"x".repeat(1000):"Türkçe &amp; Slayt "+i,hidden&&i===count));
 return z.generateAsync({type:"nodebuffer",compression:"DEFLATE"});
}
test("slide order follows presentation relationships",async()=>{
 const out=pptxPreview(await fixture());
 assert.match(out,/Slayt 1: 1 metin paragrafı/);
 assert.ok(out.indexOf("Türkçe & Slayt 2")<out.indexOf("Türkçe & Slayt 1"));
});
test("hidden slide text is not exposed",async()=>{
 const out=pptxPreview(await fixture({hidden:true}));
 assert.match(out,/Slayt 1: Gizli/);assert.doesNotMatch(out,/Türkçe & Slayt 2/);
});
test("slide and preview coverage are disclosed",async()=>{
 const out=pptxPreview(await fixture({count:10,long:true}));
 assert.match(out,/ilk 8 slayt kontrol edildi; 2 slayt incelenmedi/);assert.match(out,/0\/1 önizlemede/);assert.ok(out.length<8500);
});
test("external relationship, traversal and DTD are rejected",async()=>{
 for(const options of [{external:true},{badPath:true},{badSlide:true}]){
  const data=await fixture(options);assert.throws(()=>pptxPreview(data));
 }
});
test("chat accepts PPTX and rejects malformed archives",async()=>{
 const type="application/vnd.openxmlformats-officedocument.presentationml.presentation";
 const file={name:"test.pptx",type,dataUrl:"data:"+type+";base64,"+(await fixture()).toString("base64")};
 const result=await prepareChatAttachments([file],async()=>{throw Error("Unexpected PDF");});
 assert.equal(result.ok,true);assert.match(result.extractedTexts[0],/POWERPOINT DOSYASI/);
 const bad=await prepareChatAttachments([{...file,dataUrl:"data:"+type+";base64,YQ=="}],async()=>"");
 assert.equal(bad.ok,false);assert.equal(bad.status,422);
});
