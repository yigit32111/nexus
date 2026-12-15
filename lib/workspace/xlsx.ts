import JSZip from "jszip";
import {analyzeSheet} from "./spreadsheet-analysis.ts";

const ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const pkgrel="http://schemas.openxmlformats.org/package/2006/relationships";
const head='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
function xmlText(value:string){
 return value.replace(/_x[0-9a-f]{4}_/gi,m=>"_x005F_"+m.slice(1))
  .replace(/[\u0000-\u0008\u000B-\u001F\uD800-\uDFFF\uFFFE\uFFFF]/gu,c=>"_x"+c.charCodeAt(0).toString(16).toUpperCase().padStart(4,"0")+"_")
  .replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]!));
}
function column(index:number){
 let n=index+1,out="";
 while(n){n--;out=String.fromCharCode(65+n%26)+out;n=Math.floor(n/26);}
 return out;
}
/** Default remains text-only. Explicit typed mode permits only validated same-column aggregate formulas. */
export async function createXlsx(text:string,typed=false):Promise<Uint8Array<ArrayBuffer>>{
 if(typeof text!=="string"||!text.trim()||text.length>24000)throw Error("Invalid spreadsheet content");
 const rows=(typed?text.split(/\r?\n/):text.split("\n")).map(line=>line.split("\t"));
 if(rows.length>500||rows.some(row=>row.length>40||row.some(v=>v.length>1000)))throw Error("Spreadsheet limits exceeded");
 const width=Math.max(...rows.map(row=>row.length));
 const analysis=typed?analyzeSheet(text):null;
 if(typed&&!analysis)throw Error("Invalid typed spreadsheet");
 const cells=rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>{const ref=column(j)+(i+1);const cell=analysis?.rows[i]?.[j];if(cell?.kind==="number")return '<c r="'+ref+'"><v>'+cell.value+'</v></c>';if(cell?.kind==="formula")return '<c r="'+ref+'"><f>'+xmlText(cell.formula)+'</f><v>'+cell.value+'</v></c>';return '<c r="'+ref+'" t="inlineStr"' +(typed&&i===0?' s="1"':"")+'><is><t xml:space="preserve">'+xmlText(cell?.value??v)+'</t></is></c>';}).join("")+'</row>').join("");
 const zip=new JSZip();
 zip.file("[Content_Types].xml",head+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'+(typed?'<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>':"")+'</Types>');
 zip.file("_rels/.rels",head+'<Relationships xmlns="'+pkgrel+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
 zip.file("xl/workbook.xml",head+'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'">'+(typed?'<bookViews><workbookView/></bookViews>':"")+'<sheets><sheet name="NEXUS" sheetId="1" r:id="rId1"/></sheets>'+(typed?'<calcPr calcMode="auto" fullCalcOnLoad="1"/>':"")+'</workbook>');
 zip.file("xl/_rels/workbook.xml.rels",head+'<Relationships xmlns="'+pkgrel+'"><Relationship Id="rId1" Type="'+rel+'/worksheet" Target="worksheets/sheet1.xml"/>'+(typed?'<Relationship Id="rId2" Type="'+rel+'/styles" Target="styles.xml"/>':"")+'</Relationships>');
 zip.file("xl/worksheets/sheet1.xml",head+'<worksheet xmlns="'+ns+'"><dimension ref="A1:'+column(width-1)+rows.length+'"/>'+(typed?'<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>':"")+'<cols><col min="1" max="'+width+'" width="25" customWidth="1"/></cols><sheetData>'+cells+'</sheetData></worksheet>');
 if(typed)zip.file("xl/styles.xml",head+'<styleSheet xmlns="'+ns+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF333333"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
 const bytes=await zip.generateAsync({type:"uint8array",compression:"DEFLATE"});
 return new Uint8Array(bytes);
}
