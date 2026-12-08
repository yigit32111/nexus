/** Restricted XML event reader for bounded Office text parts. No DTD, entity expansion or I/O. */
type Attrs=Record<string,string>;
type Events={
 start:(name:string,attrs:Attrs,parents:readonly string[])=>void;
 end:(name:string,parents:readonly string[])=>void;
 text:(value:string,parents:readonly string[])=>void;
};
export function xmlEntities(value:string):string{
 return value.replace(/&([^;]{1,20});|&/g,(_,entity:string|undefined)=>{
  const named:Record<string,string>={amp:"&",lt:"<",gt:">",quot:'"',apos:"'"};
  if(entity&&Object.hasOwn(named,entity))return named[entity];
  if(entity&&/^#(?:[0-9]+|x[0-9a-f]+)$/i.test(entity)){
   const hex=entity[1].toLowerCase()==="x",n=Number.parseInt(entity.slice(hex?2:1),hex?16:10);
   if(n===9||n===10||n===13||(n>=32&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)&&n!==0xfffe&&n!==0xffff))return String.fromCodePoint(n);
  }
  throw Error("Invalid XML entity");
 });
}
export function readOfficeXml(input:Uint8Array,rootName:string,namespace:string,events:Events,requiredNamespaces:Readonly<Record<string,string>>={}):void{
 const xml=new TextDecoder("utf-8",{fatal:true}).decode(input);
 if(xml.includes("\0")||/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error("Unsupported XML");
 const token=/<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<\/[A-Za-z_][\w.:-]*\s*>|<[A-Za-z_][\w.:-]*(?:\s+[A-Za-z_][\w.:-]*\s*=\s*(?:"[^"<]*"|'[^'<]*'))*\s*\/?>|[^<]+/gy;
 const stack:string[]=[];
 let pos=0,root=false;
 const rootNamespace=rootName.includes(":")?"xmlns:"+rootName.split(":")[0]:"xmlns";
 const bindings={...requiredNamespaces,[rootNamespace]:namespace};
 while(pos<xml.length){
  token.lastIndex=pos;const match=token.exec(xml);
  if(!match)throw Error("Unsupported XML syntax");
  const value=match[0];pos=token.lastIndex;
  if(value.startsWith("<?")||value.startsWith("<!--"))continue;
  if(!value.startsWith("<")){
   if(!stack.length){if(value.trim())throw Error("Outside XML root");}
   else events.text(xmlEntities(value),stack);
   continue;
  }
  const name=value.match(/^<\/?([A-Za-z_][\w.:-]*)/)?.[1];
  if(!name)throw Error("Invalid XML tag");
  if(value.startsWith("</")){
   if(stack.pop()!==name)throw Error("Invalid XML nesting");
   events.end(name,stack);continue;
  }
  const attrs:Attrs=Object.create(null);
  const attr=/([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/g;
  for(const a of value.slice(1+name.length).matchAll(attr)){
   if(Object.hasOwn(attrs,a[1]))throw Error("Duplicate XML attribute");
   attrs[a[1]]=xmlEntities(a[2]??a[3]);
  }
  if(!stack.length){
   if(root||name!==rootName||Object.entries(bindings).some(([key,uri])=>attrs[key]!==uri))throw Error("Unsupported Office XML namespace");
   root=true;
  }else if(Object.entries(bindings).some(([key,uri])=>Object.hasOwn(attrs,key)&&attrs[key]!==uri))throw Error("Unsupported nested namespace");
  events.start(name,attrs,stack);
  if(value.endsWith("/>"))events.end(name,stack);
  else{stack.push(name);if(stack.length>128)throw Error("XML depth");}
 }
 if(!root||stack.length)throw Error("Incomplete XML");
}
