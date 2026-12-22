import {searchText} from "./history-search.ts";

export const FIND_LIMIT = 500;
type Span = {start:number; end:number};

// Keep offsets in UTF-16, the unit used by DOM Range. Most paragraphs need
// no offset map. Reconstruct it only when a match follows collapsed text.
export function textSpans(raw:string, needle:string, limit:number):Span[] {
  if(!needle || limit<=0)return [];
  const {folded}=searchText(raw);
  const spans:Span[]=[];
  let at=folded.indexOf(needle);
  while(at!==-1 && spans.length<limit){
    spans.push({start:at,end:at+needle.length});
    at=folded.indexOf(needle,at+needle.length);
  }
  if(!spans.length || folded.length===raw.length)return spans;

  // Whitespace runs and decomposed combining marks can both change lengths.
  // Only store the boundaries needed for this set of results.
  const boundaries=spans.flatMap(m=>[m.start,m.end]);
  let pos=0, cursor=0;
  function mapPart(start:number, size:number, rawSize=size){
    while(cursor<boundaries.length && boundaries[cursor]<=pos+size){
      const delta=boundaries[cursor]-pos;
      boundaries[cursor++]=start+(delta===size?rawSize:delta);
    }
    pos+=size;
  }
  for(const part of raw.matchAll(/\S+/gu)){
    const value=part[0], start=part.index;
    if(pos>0)pos++; // whitespace between words becomes a single space
    const size=searchText(value).folded.length;
    if(size===value.length){
      mapPart(start,size);
    }else if(typeof Intl.Segmenter==="function"){
      for(const {segment,index} of new Intl.Segmenter().segment(value)){
        mapPart(start+index,searchText(segment).folded.length,segment.length);
        if(cursor===boundaries.length)break;
      }
    }else{
      for(const cluster of value.matchAll(/\P{M}\p{M}*|\p{M}+/gu)){
        mapPart(start+cluster.index,searchText(cluster[0]).folded.length,cluster[0].length);
      }
    }
    if(cursor===boundaries.length)break;
  }
  return spans.map((_,i)=>({start:boundaries[2*i],end:boundaries[2*i+1]}));
}

// Search rendered prose and code. Tool controls, URLs, source panels,
// thinking blocks and account metadata are outside the searchable surface.
const blocks=".message-content > .rich-text > :is(p,.rich-heading,.rich-quote), " +
  ".message-content > .rich-text > .rich-list > div, " +
  ".message-content > .rich-text > .rich-table-wrap :is(th,td), " +
  ".message-content > .rich-text > .code-block-wrap > pre";

export function conversationMatches(root:Element, query:string){
  const needle=searchText(query).folded;
  const matches:{range:Range; block:HTMLElement}[]=[];
  if(!needle)return {matches,limited:false};
  for(const block of root.querySelectorAll<HTMLElement>(blocks)){
    const spans=textSpans(block.textContent??"",needle,FIND_LIMIT+1-matches.length);
    if(!spans.length)continue;
    const walker=document.createTreeWalker(block,NodeFilter.SHOW_TEXT);
    let node=walker.nextNode() as Text|null;
    let offset=0;
    function locate(index:number, end:boolean){
      while(node && (index>offset+node.length || (!end && index===offset+node.length))){
        offset+=node.length;
        node=walker.nextNode() as Text|null;
      }
      return node && {node,index:index-offset};
    }
    for(const span of spans){
      if(matches.length===FIND_LIMIT)return {matches,limited:true};
      const start=locate(span.start,false), end=locate(span.end,true);
      if(!start||!end)continue;
      const range=document.createRange();
      range.setStart(start.node,start.index);
      range.setEnd(end.node,end.index);
      matches.push({range,block});
    }
  }
  return {matches,limited:false};
}
