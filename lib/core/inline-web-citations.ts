/**
 * Presentation-only cleanup of numbered web citations. Raw stored model answers
 * and source records remain unchanged. Protect code, math, links and array indices.
 */
export function withoutInlineWebCitations(text:string,sourceCount:number):string{
 if(!Number.isSafeInteger(sourceCount)||sourceCount<1||sourceCount>6)return text;
 const protectedParts=/(\x60{3}[\s\S]*?(?:\x60{3}|$)|~~~[\s\S]*?(?:~~~|$)|\x60+[^\x60\n]*\x60+|\$\$[\s\S]*?\$\$|\$[^\n$]+\$|\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]|\[[^\]\n]*\]\([^\n)]*\)|https?:\/\/[^\s<>]+)/g;
 return text.split(protectedParts).map((part,i)=>{
  if(i%2===1)return part;
  return part.replace(/([ \t]+)((?:\[[1-9]\d?(?:[ \t]*,[ \t]*[1-9]\d?)*\][ \t]*)+)(?=[.,;:!?…\n]|$|[A-ZÇĞİÖŞÜ])/gu,(match,space:string,group:string)=>{
   const ids=group.match(/\d+/g)??[];
   if(!ids.length||ids.some(id=>Number(id)>sourceCount))return match;
   return /[ \t]$/.test(group)?" ":"";
  });
 }).join("");
}
