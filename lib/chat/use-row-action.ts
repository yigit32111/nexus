"use client";
import {useCallback,useLayoutEffect,useRef} from "react";

// Row actions are DOM event handlers. A memoized row should dispatch to the
// latest committed workspace, never to a render that React abandoned.
export function useRowAction<Args extends unknown[]>(handler:(...args:Args)=>void){
  const latest=useRef(handler);
  useLayoutEffect(()=>{latest.current=handler;},[handler]);
  return useCallback((...args:Args)=>latest.current(...args),[]);
}
