import {readBoundedZipMember} from "./bounded-zip.ts";
import {readOfficeXml} from "./office-xml.ts";

const P="http://schemas.openxmlformats.org/presentationml/2006/main";
const A="http://schemas.openxmlformats.org/drawingml/2006/main";
const R="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PKG="http://schemas.openxmlformats.org/package/2006/relationships";
const MAX_SLIDES=8,MAX_PART_BYTES=6*1024*1024,MAX_SLIDE_PREVIEW=800;
const noop=()=>{};

export function pptxPreview(input:Buffer):string{
 let bytes=0;
 const read=(name:string)=>{
  const part=readBoundedZipMember(input,name);
  bytes+=part.length;if(bytes>MAX_PART_BYTES)throw Error("Presentation XML budget");
  return part;
 };
 const ids:string[]=[];
 const relationships=new Map<string,{type:string;target:string;external:boolean}>();
 readOfficeXml(read("ppt/presentation.xml"),"p:presentation",P,{
  start(n,a,parents){
   if(n==="p:sldId"&&parents.join("/") === "p:presentation/p:sldIdLst"){
    if(!a["r:id"]||ids.length>=512)throw Error("Slide inventory");
    ids.push(a["r:id"]);
   }
  },end:noop,text:noop,
 },{"xmlns:r":R});
 if(!ids.length||new Set(ids).size!==ids.length)throw Error("Slide inventory");
 readOfficeXml(read("ppt/_rels/presentation.xml.rels"),"Relationships",PKG,{
  start(n,a,p){
   if(n==="Relationship"&&p.length===1){
    if(!a.Id||!a.Type||!a.Target||relationships.has(a.Id)||relationships.size>=2048)throw Error("Presentation relationship");
    relationships.set(a.Id,{type:a.Type,target:a.Target,external:!!a.TargetMode&&a.TargetMode!=="Internal"});
   }
  },end:noop,text:noop,
 });
 const targets=ids.map(id=>{
  const rel=relationships.get(id);
  if(!rel||rel.external||rel.type!==R+"/slide")throw Error("Unsupported slide relationship");
  const path=rel.target.startsWith("/ppt/")?rel.target.slice(1):"ppt/"+rel.target;
  if(!/^ppt\/slides\/slide[1-9][0-9]{0,5}\.xml$/.test(path))throw Error("Unsupported slide path");
  return path;
 });
 if(new Set(targets).size!==targets.length)throw Error("Duplicate slides");
 const sections:string[]=[];
 for(const [index,target] of targets.slice(0,MAX_SLIDES).entries()){
  let hidden=false,paragraph="",depth=-1,total=0,used=0,omitted=false;
  const lines:string[]=[];
  readOfficeXml(read(target),"p:sld",P,{
   start(n,a,p){
    if(!p.length)hidden=a.show==="0"||a.show==="false";
    if(hidden)return;
    if(n==="a:p"&&p.includes("p:spTree")&&depth===-1){paragraph="";depth=p.length;}
    if(n==="a:br"&&depth!==-1)paragraph+="\n";
   },
   text(v,p){if(!hidden&&depth!==-1&&p.at(-1)==="a:t")paragraph+=v;},
   end(n,p){
    if(hidden||n!=="a:p"||depth!==p.length)return;
    depth=-1;
    const line=paragraph.trim();paragraph="";
    if(!line)return;
    total++;
    const escaped=JSON.stringify(line);
    if(!omitted&&used+escaped.length+1<=MAX_SLIDE_PREVIEW){lines.push(escaped);used+=escaped.length+1;}else omitted=true;
   },
  },{"xmlns:a":A});
  sections.push("Slayt "+(index+1)+": "+(hidden?"Gizli; içeriği aktarılmadı.":total+" metin paragrafı, "+lines.length+"/"+total+" önizlemede.\n"+lines.join("\n")));
 }
 return "Sunum: "+ids.length+" slayt; ilk "+Math.min(ids.length,MAX_SLIDES)+" slayt kontrol edildi; "+Math.max(0,ids.length-MAX_SLIDES)+" slayt incelenmedi.\n"+
 "Metinler sunum sırasına göre; eksik önizleme tüm sunumu temsil etmez. Notlar, görseller, grafikler, animasyon, biçimlendirme ve dış bağlantılar incelenmedi.\n"+sections.join("\n\n");
}
