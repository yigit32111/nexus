/** Small allowlisted MathML AST for nested fractions, roots and scripts. No HTML, URLs or evaluation. */
export type MathTag="mrow"|"mi"|"mn"|"mo"|"mtext"|"mfrac"|"msqrt"|"mroot"|"msub"|"msup"|"msubsup";
export type MathNode={tag:MathTag;text?:string;children?:MathNode[]};
const commands:Readonly<Record<string,string>>=Object.freeze({
 rightarrow:"→",to:"→",leftarrow:"←",leftrightarrow:"↔",Rightarrow:"⇒",times:"×",cdot:"·",div:"÷",pm:"±",mp:"∓",
 le:"≤",leq:"≤",ge:"≥",geq:"≥",ne:"≠",neq:"≠",approx:"≈",equiv:"≡",infty:"∞",sum:"∑",prod:"∏",int:"∫",partial:"∂",nabla:"∇",
 alpha:"α",beta:"β",gamma:"γ",delta:"δ",Delta:"Δ",theta:"θ",lambda:"λ",mu:"μ",pi:"π",rho:"ρ",sigma:"σ",Sigma:"Σ",phi:"φ",omega:"ω",Omega:"Ω",in:"∈",notin:"∉",cup:"∪",cap:"∩",forall:"∀",exists:"∃",circ:"°"
});
const functions=new Set(["sin","cos","tan","ln","log","lim","exp","max","min"]);
export function parseStructuredMath(raw:string):MathNode|null{
 // Simple expressions retain the existing readable Unicode presentation.
 if(raw.length>4000||/<\/?[A-Za-z][A-Za-z0-9:_-]*(?:\s[^<>]{0,240})?\/?>|<!--|<!DOCTYPE/i.test(raw)||! /\\{1,2}(?:(?:d|t)?frac|sqrt)\b/.test(raw))return null;
 const s=raw.trim().replace(/\\{1,2}([_^])/g,"$1");let pos=0,nodes=0;
 const fail=():never=>{throw Error("unsupported math");};
 const make=(tag:MathTag,children?:MathNode[],value?:string):MathNode=>{
  if(++nodes>500)fail();
  return value!==undefined?{tag,text:value}:{tag,children:children??[]};
 };
 const spaces=()=>{while(pos<s.length&&/\s/.test(s[pos]))pos++;};
 const group=(depth:number):MathNode=>{
  spaces();if(s[pos++]!=="{")fail();
  return sequence(depth+1,"}");
 };
 function atom(depth:number,single=false):MathNode{
  if(depth>12)fail();spaces();
  const ch=s[pos];if(!ch)fail();
  if(ch==="{")return group(depth);
  if(ch==="\\"){
   const m=s.slice(pos).match(/^\\{1,2}([A-Za-z]+)/);if(!m)return fail();
   pos+=m[0].length;const name=m[1];
   if(["frac","dfrac","tfrac"].includes(name))return make("mfrac",[group(depth),group(depth)]);
   if(name==="sqrt"){
    spaces();let index:MathNode|undefined;
    if(s[pos]==="["){pos++;index=sequence(depth+1,"]");}
    const radicand=group(depth);
    return index?make("mroot",[radicand,index]):make("msqrt",[radicand]);
   }
   if(name==="text"||name==="mathrm"||name==="operatorname"){
    spaces();const m=s.slice(pos).match(/^\{([^{}\\]{1,240})\}/);if(!m)return fail();
    pos+=m[0].length;return make("mtext",undefined,m[1]);
   }
   if(name==="left"||name==="right"){
    spaces();const fence=s[pos++];if(!fence||!"()[]|".includes(fence))return fail();
    return make("mo",undefined,fence);
   }
   if(functions.has(name))return make("mi",undefined,name);
   if(!Object.hasOwn(commands,name))return fail();
   const value=commands[name];return make(/^[\p{L}]+$/u.test(value)?"mi":"mo",undefined,value);
  }
  if(/[0-9]/.test(ch)){
   const value=single?ch:s.slice(pos).match(/^\d+(?:[.,]\d+)?/)![0];
   pos+=value.length;return make("mn",undefined,value);
  }
  if(/[\p{L}]/u.test(ch)){pos++;return make("mi",undefined,ch);}
  if("+-−=*/×·÷±<>≤≥≈≠()[]|,:;!°→←↔∞".includes(ch)){pos++;return make("mo",undefined,ch);}
  return fail();
 }
 function sequence(depth:number,end?:string):MathNode{
  if(depth>12)return fail();
  const children:MathNode[]=[];
  for(;;){
   spaces();
   if(end&&s[pos]===end){pos++;break;}
   if(pos>=s.length){if(end)fail();break;}
   let base=atom(depth),sub:MathNode|undefined,sup:MathNode|undefined;
   spaces();
   while(s[pos]==="_"||s[pos]==="^"){
    const mark=s[pos++];const value=atom(depth+1,true);
    if(mark==="_"){if(sub)fail();sub=value;}else{if(sup)fail();sup=value;}
    spaces();
   }
   if(sub&&sup)base=make("msubsup",[base,sub,sup]);
   else if(sub)base=make("msub",[base,sub]);
   else if(sup)base=make("msup",[base,sup]);
   children.push(base);
  }
  if(!children.length)return fail();
  return make("mrow",children);
 }
 try{return sequence(0);}catch{return null;}
}
