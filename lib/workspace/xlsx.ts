import JSZip from "jszip";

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
/** Text-only XLSX export. No formulas, external references, macros or paths from input. */
export async function createXlsx(text:string):Promise<Uint8Array<ArrayBuffer>>{
 if(typeof text!=="string"||!text.trim()||text.length>24000)throw Error("Invalid spreadsheet content");
 const rows=text.split("\n").map(line=>line.split("\t"));
 if(rows.length>500||rows.some(row=>row.length>40||row.some(v=>v.length>1000)))throw Error("Spreadsheet limits exceeded");
 const width=Math.max(...rows.map(row=>row.length));
 const cells=rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>'<c r="'+column(j)+(i+1)+'" t="inlineStr"><is><t xml:space="preserve">'+xmlText(v)+'</t></is></c>').join("")+'</row>').join("");
 const zip=new JSZip();
 zip.file("[Content_Types].xml",head+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
 zip.file("_rels/.rels",head+'<Relationships xmlns="'+pkgrel+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
 zip.file("xl/workbook.xml",head+'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets><sheet name="NEXUS" sheetId="1" r:id="rId1"/></sheets></workbook>');
 zip.file("xl/_rels/workbook.xml.rels",head+'<Relationships xmlns="'+pkgrel+'"><Relationship Id="rId1" Type="'+rel+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>');
 zip.file("xl/worksheets/sheet1.xml",head+'<worksheet xmlns="'+ns+'"><dimension ref="A1:'+column(width-1)+rows.length+'"/><cols><col min="1" max="'+width+'" width="25" customWidth="1"/></cols><sheetData>'+cells+'</sheetData></worksheet>');
 const bytes=await zip.generateAsync({type:"uint8array",compression:"DEFLATE"});
 return new Uint8Array(bytes);
}
