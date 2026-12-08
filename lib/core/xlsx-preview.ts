import {XlsxStatistics} from "./xlsx-statistics.ts";
import {readBoundedZipMember} from "./bounded-zip.ts";
import {readOfficeXml} from "./office-xml.ts";
const NS="http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PKG="http://schemas.openxmlformats.org/package/2006/relationships";
const SHEET_LIMIT=4,PART_LIMIT=6*1024*1024,PREVIEW_LIMIT=950;
type Sheet={name:string;id:string;hidden:boolean};
type Relationship={type:string;target:string;external:boolean};
export function xlsxPreview(input:Buffer,onBars?:(bars:{label:string;value:number}[])=>void):string{
 let totalBytes=0;
 const read=(name:string)=>{
  const part=readBoundedZipMember(input,name);
  totalBytes+=part.length;
  if(totalBytes>PART_LIMIT)throw Error("Workbook XML budget");
  return part;
 };
 const sheets:Sheet[]=[];
 const rels=new Map<string,Relationship>();
 const noop=()=>{};
 readOfficeXml(read("xl/workbook.xml"),"workbook",NS,{
  start(name,a,p){
   if(name==="sheet"&&p.join("/") === "workbook/sheets"){
    if(!a.name||a.name.length>100||!a["r:id"]||sheets.length>=256)throw Error("Workbook sheets");
    sheets.push({name:a.name,id:a["r:id"],hidden:a.state==="hidden"||a.state==="veryHidden"});
   }
  },end:noop,text:noop,
 });
 if(!sheets.length||new Set(sheets.map(s=>s.id)).size!==sheets.length)throw Error("Workbook sheets");
 readOfficeXml(read("xl/_rels/workbook.xml.rels"),"Relationships",PKG,{
  start(name,a,p){
   if(name==="Relationship"&&p.length===1){
    if(!a.Id||rels.has(a.Id)||rels.size>=2048||!a.Type||!a.Target)throw Error("Workbook relationship");
    rels.set(a.Id,{type:a.Type,target:a.Target,external:!!a.TargetMode&&a.TargetMode!=="Internal"});
   }
  },end:noop,text:noop,
 });
 function target(r:Relationship|undefined,kind:"worksheet"|"sharedStrings"):string{
  if(!r||r.external||r.type!==REL+"/"+kind)throw Error("Unsupported workbook relationship");
  const path=r.target.startsWith("/xl/")?r.target.slice(1):"xl/"+r.target;
  if(kind==="worksheet"?!/^xl\/worksheets\/[A-Za-z0-9_.-]{1,80}\.xml$/.test(path):path!=="xl/sharedStrings.xml")throw Error("Unsupported workbook part");
  return path;
 }
 const shared:string[]=[];
 const ss=[...rels.values()].filter(r=>r.type===REL+"/sharedStrings");
 if(ss.length>1)throw Error("Duplicate shared strings");
 if(ss.length){
  let current="";
  readOfficeXml(read(target(ss[0],"sharedStrings")),"sst",NS,{
   start(n,_a,p){if(n==="si"&&p.length===1)current="";},
   text(v,p){if(p.at(-1)==="t"&&p[1]==="si"&&!p.includes("rPh"))current+=v;},
   end(n,p){if(n==="si"&&p.length===1){if(shared.length>=50000)throw Error("Shared string count");shared.push(current);}},
  });
 }
 const visible=sheets.filter(s=>!s.hidden);
 const inspected=visible.slice(0,SHEET_LIMIT);
 if(!inspected.length)throw Error("No visible worksheet");
 const summary:string[]=[];
 const chartBars:{label:string;value:number}[]=[];
 for(const s of inspected){
  let current:{ref:string;type:string;value:string;inline:string;formula:boolean}|null=null;
  let cells=0,rows=0,formulas=0,used=0,shown=0,omitted=false;
  const lines:string[]=[];
  const statistics=new XlsxStatistics();
  readOfficeXml(read(target(rels.get(s.id),"worksheet")),"worksheet",NS,{
   start(n,a,p){
    if(n==="row"&&p.join("/")==="worksheet/sheetData")rows++;
    if(n==="c"&&p.join("/")==="worksheet/sheetData/row"){
     if(current||!a.r||!/^[A-Z]{1,3}[1-9][0-9]{0,6}$/.test(a.r))throw Error("Cell reference");
     current={ref:a.r,type:a.t??"n",value:"",inline:"",formula:false};
    }
    if(n==="f"&&current&&p.at(-1)==="c")current.formula=true;
   },
   text(v,p){
    if(!current)return;
    if(p.at(-1)==="v"&&p.at(-2)==="c")current.value+=v;
    if(p.at(-1)==="t"&&p.includes("is")&&!p.includes("rPh"))current.inline+=v;
   },
   end(n,p){
    if(n!=="c"||p.join("/")!=="worksheet/sheetData/row"||!current)return;
    const c=current;current=null;cells++;
    if(c.formula)formulas++;
    statistics.add(c.ref,c.type,c.value,c.formula);
    let value=c.type==="inlineStr"?c.inline:c.value;
    if(c.type==="s"){
     if(!/^(0|[1-9][0-9]*)$/.test(value)||Number(value)>=shared.length)throw Error("Shared string reference");
     value=shared[Number(value)];
    }
    if(c.type==="b"){if(value!=="0"&&value!=="1")throw Error("Boolean cell");value=value==="1"?"TRUE":"FALSE";}
    // Shared strings may be referenced many times. Never repeatedly serialize
    // oversized strings or cells after the bounded preview has filled.
    if(!omitted){
     if(value.length>PREVIEW_LIMIT-used)omitted=true;
     else{
      const line=c.ref+": "+JSON.stringify(value)+(c.formula?(value?" [formülün kayıtlı sonucu; güncelliği doğrulanmadı]":" [formül; kayıtlı sonuç yok]"):"");
      if(used+line.length+1<=PREVIEW_LIMIT){lines.push(line);used+=line.length+1;shown++;}else omitted=true;
     }
    }
   },
  });
  if(onBars)chartBars.push(...statistics.chartBars().map(bar=>({label:"İncelenen sayfa "+(summary.length+1)+" / "+bar.label,value:bar.value})));
  summary.push("Sayfa "+JSON.stringify(s.name)+": "+rows+" satır kaydı, "+cells+" hücre kaydı, "+formulas+" formül. Önizleme "+shown+"/"+cells+" hücre.\n"+statistics.report()+"\n"+lines.join("\n"));
 }
 onBars?.(chartBars);
 return "Çalışma kitabı: "+sheets.length+" sayfa, "+inspected.length+" görünür sayfa incelendi; "+(sheets.length-inspected.length)+" sayfa incelenmedi ("+(sheets.length-visible.length)+" gizli)."+
 "\nYalnızca kayıtlı hücre verileri ve sınırlı önizleme; formüller hesaplanmadı. Biçim, tarih dönüşümü, grafik, makro ve dış bağlantılar işlenmedi. Sayısal sunucu özeti incelenen sayfanın kayıtlı hücreleriyle sınırlıdır; tarihler Excel seri sayısı olabilir. Eksik önizlemeden tüm dosya istatistiği çıkarma.\n"+summary.join("\n\n");
}
