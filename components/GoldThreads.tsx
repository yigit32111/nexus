"use client";
import {memo,useEffect,useId,useRef} from "react";
import s from "./GoldThreads.module.css";

// Two families of Bézier curves share a crossing point at the brand mark.
function wave(i:number){
 const t=i/28;
 return "M0 "+(68+65*t)+" C190 "+(-98+175*t)+" 265 "+(271-189*t)+" 500 93 S815 "+(-76+228*t)+" 1000 "+(77+35*t);
}
function loop(i:number){
 const t=i/64;
 return "M300 248 C"+(22+187*t)+" "+(-292+400*t)+" "+(-85+175*t)+" "+(475+208*t)+" 300 248 S"+(760-175*t)+" "+(90-230*t)+" 574 229 Q"+(492-85*t)+" "+(682-233*t)+" 300 248Z";
}

export const GoldThreads=memo(function GoldThreads({large=false}:{large?:boolean}){
 const id=useId().replace(/:/g,"");
 const root=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const host=root.current;
  if(!host||!host.animate||!window.matchMedia)return;
  const media=window.matchMedia("(prefers-reduced-motion: no-preference)");
  const effects:Animation[]=[];
  const stop=()=>{for(const animation of effects.splice(0))animation.cancel();};
  const play=()=>{
   stop();
   if(!media.matches||host.closest('[data-motion="reduced"]'))return;
   const strokes=host.querySelectorAll("g");
   strokes.forEach((group,i)=>{
    effects.push(group.animate([{opacity:0,scale:"1 .6"},{}],
     {delay:i*80,duration:850,easing:"ease-out",fill:"backwards"}));
   });
   if(strokes[1])effects.push(strokes[1].animate([{translate:"-3% 0"},{translate:"0 0"}],
    {duration:3500,easing:"ease-in-out"}));
   if(!large)host.closest(".welcome-panel")?.querySelectorAll("h1, p, .prompt-grid button").forEach((node,i)=>{
    effects.push(node.animate([{translate:"0 10px",opacity:0},{}],
     {duration:450,delay:i*55,easing:"ease-out",fill:"backwards"}));
   });
  };
  play();
  media.addEventListener("change",play);
  window.addEventListener("nexus:motion",stop);
  return ()=>{media.removeEventListener("change",play);window.removeEventListener("nexus:motion",stop);stop();};
 },[large]);
 return <div ref={root} className={large?s.sculpture:s.wave} aria-hidden="true">
  <svg viewBox={large?"-15 -95 655 615":"0 -48 1000 281"} fill="none" preserveAspectRatio={large?"xMidYMid meet":"none"}>
   <defs><linearGradient id={id} x1="0%" y1="10%" x2="100%" y2="90%">
    <stop stopColor="#926009"/><stop offset=".24" stopColor="#ffd500"/>
    <stop offset=".45" stopColor="#fff6bb"/><stop offset=".62" stopColor="#b27b00"/>
    <stop offset=".84" stopColor="#ffdd31"/><stop offset="1" stopColor="#ffe794"/>
   </linearGradient></defs>
   {[0,1].map(layer=><g key={layer} stroke={"url(#"+id+")"} transform={layer?(large?"rotate(-18 300 248)":"rotate(180 500 92)"):""} opacity={layer ? 0.36 : 0.96}>
    {Array.from({length:large?65:29},(_,i)=><path key={i} d={large?loop(i):wave(i)}
      strokeWidth={large?1.25:1} opacity={i % 7 === 0 ? 1 : large ? 0.68 : 0.54}/>)}
   </g>)}
  </svg>
 </div>;
});
