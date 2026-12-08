import {readBoundedZipMember} from "./bounded-zip.ts";
const PREVIEW=8000;
function decode(text:string):string{
 return text.replace(/&([^;]{1,20});|&/g,(_,entity:string|undefined)=>{
  const named:Record<string,string>={amp:"&",lt:"<",gt:">",quot:'"',apos:"'"};
  if(entity&&Object.hasOwn(named,entity))return named[entity];
  if(entity&&/^#(?:[0-9]+|x[0-9a-f]+)$/i.test(entity)){
   const hex=entity[1].toLowerCase()==="x",n=Number.parseInt(entity.slice(hex?2:1),hex?16:10);
   if(n===9||n===10||n===13||(n>=32&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)&&n!==0xfffe&&n!==0xffff))return String.fromCodePoint(n);
  }
  throw Error("Invalid XML entity");
 });
}
/** Restricted WordprocessingML body reader. No DTDs, external entities, links or embedded objects. */
export function docxPreview(input:Buffer):string{
 const xml=new TextDecoder("utf-8",{fatal:true}).decode(readBoundedZipMember(input,"word/document.xml"));
 if(xml.includes("\0")||/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error("Unsupported XML");
 const token=/<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<\/?[A-Za-z_][\w.:-]*(?:\s+[A-Za-z_][\w.:-]*\s*=\s*(?:"[^"<]*"|'[^'<]*'))*\s*\/?>|[^<]+/gy;
 const stack:string[]=[];
 let pos=0,root=false,body=false,paragraphs=0,tableCells=0,used=0,omitted=false,paragraph="";
 const lines:string[]=[];
 while(pos<xml.length){
  token.lastIndex=pos;
  const match=token.exec(xml);
  if(!match)throw Error("Unsupported XML syntax");
  const value=match[0];pos=token.lastIndex;
  if(value.startsWith("<?")||value.startsWith("<!--"))continue;
  if(!value.startsWith("<")){
   if(!stack.length&&value.trim())throw Error("XML outside root");
   if(stack.at(-1)==="w:t"&&stack.includes("w:body")&&stack.includes("w:p")&&!stack.includes("w:del"))paragraph+=decode(value);
   continue;
  }
  const name=value.match(/^<\/?([A-Za-z_][\w.:-]*)/)?.[1];
  if(!name)throw Error("XML tag");
  if(value.startsWith("</")){
   if(stack.at(-1)!==name)throw Error("XML nesting");
   if(name==="w:p"&&stack.includes("w:body")&&!stack.includes("w:del")){
    const line=paragraph.trim();paragraph="";
    if(line){
     paragraphs++;
     const display=(stack.includes("w:tc")?"[Tablo hücresi] ":"")+line;
     if(!omitted&&used+display.length+1<=PREVIEW){lines.push(display);used+=display.length+1;}else omitted=true;
    }
   }
   stack.pop();continue;
  }
  if(!stack.length){
   if(root||name!=="w:document"||!(/\bxmlns:w\s*=\s*["']http:\/\/schemas\.openxmlformats\.org\/wordprocessingml\/2006\/main["']/.test(value)))throw Error("Unsupported Word namespace");
   root=true;
  }
  if(name==="w:body"&&stack.length===1)body=true;
  if(stack.includes("w:body")&&!stack.includes("w:del")){
   if(name==="w:p")paragraph="";
   if(name==="w:tc")tableCells++;
   if(stack.includes("w:p")&&(name==="w:tab"||name==="w:br"))paragraph+=name==="w:tab"?"\t":"\n";
  }
  if(!value.endsWith("/>")){stack.push(name);if(stack.length>128)throw Error("XML depth");}
 }
 if(stack.length||!root||!body||!paragraphs)throw Error("No readable Word body");
 return "Ana belge: "+paragraphs+" metin paragrafı, "+tableCells+" tablo hücresi.\n"+
  "Önizleme: "+lines.length+"/"+paragraphs+" paragraf. "+
  (omitted?"Yalnızca ilk paragraflar gösteriliyor.":"Okunabilir ana metin önizlemede.")+
  "\nÜstbilgi, altbilgi, dipnot, görsel, gömülü nesne ve biçimlendirme incelenmedi.\n"+lines.join("\n");
}
