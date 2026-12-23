"use client";

import {useLayoutEffect, useRef, useState, type RefObject} from "react";
import {ChevronDown, ChevronUp, Search, X} from "lucide-react";
import {conversationMatches} from "../lib/chat/conversation-find";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import type {Message} from "../types/nexus";

type Props = {
  scrollRef:RefObject<HTMLDivElement|null>;
  messages:readonly Message[];
  onClose:()=>void;
  onReveal:()=>void;
};

export function ConversationFind({scrollRef,messages,onClose,onReveal}:Props){
  const {t,language}=useInterfaceLanguage();
  const [query,setQuery]=useState("");
  const [position,setPosition]=useState(0);
  const [result,setResult]=useState<ReturnType<typeof conversationMatches>&{query:string}>({
    matches:[],limited:false,query:"",
  });
  const input=useRef<HTMLInputElement>(null);
  const reveal=useRef(false);
  const total=result.matches.length;
  const index=Math.min(position,Math.max(0,total-1));
  const active=result.matches[index];
  const count=total ? (index+1)+" / "+total+(result.limited?"+":"") : t("Sonuç yok");

  useLayoutEffect(()=>{input.current?.focus({preventScroll:true})},[]);
  useLayoutEffect(()=>{
    const root=scrollRef.current;
    if(!root)return;
    const next=conversationMatches(root,query);
    setResult({...next,query});
    if(!next.matches.length || !CSS.highlights || typeof Highlight==="undefined")return;
    CSS.highlights.set("nexus-find",new Highlight(...next.matches.map(m=>m.range)));
    return ()=>{CSS.highlights.delete("nexus-find")};
  },[query,messages,language,scrollRef]);

  useLayoutEffect(()=>{
    const root=scrollRef.current;
    if(!root||!active||query!==result.query)return;
    const {range,block}=active;
    const supportsHighlights=Boolean(CSS.highlights && typeof Highlight!=="undefined");
    if(supportsHighlights){
      const current=new Highlight(range);
      current.priority=1;
      CSS.highlights.set("nexus-find-current",current);
    }else block.dataset.findCurrent="true";

    // A streamed update may refresh highlights, but must not pull the
    // reader back to a result they have intentionally scrolled away from.
    if(reveal.current){
      reveal.current=false;
      revealMatch(root,active,onReveal);
    }
    return ()=>{
      if(supportsHighlights)CSS.highlights.delete("nexus-find-current");
      else delete block.dataset.findCurrent;
    };
  },[active,query,result.query,scrollRef,onReveal]);

  function move(step:number){
    if(!total)return;
    if(total===1 && scrollRef.current)return revealMatch(scrollRef.current,active,onReveal);
    reveal.current=true;
    setPosition((index+step+total)%total);
  }
  function close(){
    onClose();
    document.getElementById("conversation-find-toggle")?.focus({preventScroll:true});
  }
  return <div className="conversation-find" id="conversation-find" role="search" aria-label={t("Bu sohbette ara")}
    onKeyDown={event=>{
      if(event.nativeEvent.isComposing)return;
      if(event.key==="Escape"){event.preventDefault();event.stopPropagation();close()}
      else if(event.key==="Enter" && event.target===input.current){event.preventDefault();move(event.shiftKey?-1:1)}
    }}>
    <Search size={16} aria-hidden="true"/>
    <input ref={input} type="text" autoComplete="off" spellCheck={false} enterKeyHint="search"
      aria-label={t("Bu sohbette ara")} placeholder={t("Bu sohbette ara")} value={query}
      onChange={e=>{reveal.current=true;setQuery(e.target.value);setPosition(0)}}/>
    <span role="status" aria-atomic="true" title={result.limited?t("İlk 500 eşleşme gösteriliyor"):undefined}>
      {query.trim()?count:""}
    </span>
    <button type="button" aria-label={t("Önceki eşleşme")} title={t("Önceki eşleşme")} disabled={total<2} onClick={()=>move(-1)}><ChevronUp size={18}/></button>
    <button type="button" aria-label={t("Sonraki eşleşme")} title={t("Sonraki eşleşme")} disabled={total<2} onClick={()=>move(1)}><ChevronDown size={18}/></button>
    <button type="button" aria-label={t("Aramayı kapat")} title={t("Aramayı kapat")} onClick={close}><X size={17}/></button>
  </div>;
}

function revealMatch(root:HTMLElement,{range,block}:{range:Range;block:HTMLElement},onReveal:()=>void){
  const bounds=root.getBoundingClientRect();
  const rect=range.getClientRects()[0]??block.getBoundingClientRect();
  if(rect.top<bounds.top+8 || rect.bottom>bounds.bottom-8){
    root.scrollTop+=rect.top-bounds.top-(root.clientHeight-rect.height)/2;
  }
  // A composer resize can run layout effects before the browser emits scroll.
  // Record the new reading position now so it survives that render.
  onReveal();
  const inner=block.closest<HTMLElement>(".rich-table-wrap,pre");
  if(inner){
    const view=inner.getBoundingClientRect();
    if(rect.left<view.left||rect.right>view.right)inner.scrollLeft+=rect.left-view.left-12;
  }
}
