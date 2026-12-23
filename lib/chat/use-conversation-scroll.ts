"use client";
import {useCallback, useLayoutEffect, useRef, useState} from "react";
import {isAwayFromLatest} from "./scroll-position";

export type SearchTarget = {chatId:string; messageId:string};

export function useConversationScroll(chatId:string|undefined, searchTarget?:SearchTarget) {
  const scrollRef=useRef<HTMLDivElement>(null);
  const contentRef=useRef<HTMLDivElement>(null);
  const followsLatest=useRef(true);
  const [showJump,setShowJump]=useState(false);
  const targetRef=useRef<HTMLElement>(null);
  function jumpToLatest(){
    const el=scrollRef.current;if(!el)return;
    followsLatest.current=true;
    el.scrollTop=el.scrollHeight;
    // The button disappears after activation; keep keyboard focus in the conversation.
    el.focus({preventScroll:true});
    setShowJump(false);
  }
  const onConversationScroll=useCallback(()=>{
    const el=scrollRef.current;if(!el)return;
    const away=isAwayFromLatest(el);
    followsLatest.current=!away;
    setShowJump(away);
  },[]);
  // New conversations start at their own latest message, not the old scroll offset.
  useLayoutEffect(()=>{
    const el=scrollRef.current,content=contentRef.current;
    if(!el||!content)return;
    followsLatest.current=true;
    el.scrollTop=el.scrollHeight;
    setShowJump(false);
    // Keep streaming text, loaded images and composer/viewport resizing pinned only
    // when the reader has not intentionally scrolled back.
    if(typeof ResizeObserver==="undefined")return;
    const observer=new ResizeObserver(()=>{
      if(followsLatest.current)el.scrollTop=el.scrollHeight;
      else if(!isAwayFromLatest(el)){followsLatest.current=true;el.scrollTop=el.scrollHeight;setShowJump(false);}
    });
    observer.observe(el);observer.observe(content);
    return ()=>observer.disconnect();
  },[chatId]);
  // Fallback for browsers without ResizeObserver, and synchronous updates while pinned.
  useLayoutEffect(()=>{
    const el=scrollRef.current;
    if(el&&followsLatest.current)el.scrollTop=el.scrollHeight;
  });

  // Each explicit selection is a new target, including repeat clicks. Typing,
  // streaming and returning to a chat normally must not replay an old jump.
  useLayoutEffect(()=>{
    const el=scrollRef.current;
    const row=targetRef.current;
    if(!searchTarget||!el||!row)return;
    const box=row.getBoundingClientRect();
    const inset=Math.max(0,(el.clientHeight-box.height)/2);
    el.scrollTop+=box.top-el.getBoundingClientRect().top-inset;
    row.focus({preventScroll:true});
    onConversationScroll();
  },[searchTarget,onConversationScroll]);

  return {scrollRef,contentRef,targetRef,onConversationScroll,showJump,jumpToLatest};
}
