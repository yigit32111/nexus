import {parseStructuredMath} from "./math-structure.ts";
/** Presentation-only bounded conversion of common LaTeX notation. No HTML or evaluation. */
const symbols:Readonly<Record<string,string>>=Object.freeze({
 rightarrow:"→",to:"→",longrightarrow:"⟶",leftarrow:"←",leftrightarrow:"↔",Rightarrow:"⇒",Leftarrow:"⇐",Leftrightarrow:"⇔",rightarrowtail:"↣",
 times:"×",cdot:"·",div:"÷",pm:"±",mp:"∓",le:"≤",leq:"≤",ge:"≥",geq:"≥",ne:"≠",neq:"≠",approx:"≈",equiv:"≡",infty:"∞",sum:"∑",prod:"∏",int:"∫",partial:"∂",nabla:"∇",
 alpha:"α",beta:"β",gamma:"γ",delta:"δ",Delta:"Δ",theta:"θ",lambda:"λ",mu:"μ",pi:"π",rho:"ρ",sigma:"σ",Sigma:"Σ",phi:"φ",omega:"ω",Omega:"Ω",in:"∈",notin:"∉",subset:"⊂",subseteq:"⊆",cup:"∪",cap:"∩",forall:"∀",exists:"∃",degree:"°",circ:"°"
});
const sub:Readonly<Record<string,string>>=Object.freeze(Object.fromEntries([... "0123456789+-=()aehi jklmnoprstuvx".replaceAll(" ","")].map((c,i)=>[c,[..."₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ"][i]])));
const sup:Readonly<Record<string,string>>=Object.freeze(Object.fromEntries([..."0123456789+-=()in"].map((c,i)=>[c,[..."⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁱⁿ"][i]])));
function script(raw:string,map:Readonly<Record<string,string>>,marker:string){
 return [...raw].every(c=>Object.hasOwn(map,c))?[...raw].map(c=>map[c]).join(""):marker+"("+raw+")";
}
/** Preserve reaction conditions in a plain-text arrow label. */
function labeledArrow(raw:string):string{
 return raw.replace(/\\{1,2}(xrightarrow|xleftarrow)\{(?:\\{1,2}text\{([^{}\n\\]{1,160})\}|([^{}\n\\]{1,160}))\}/g,(_match,name:string,nested:string|undefined,plain:string|undefined)=>(name==="xrightarrow"?"→":"←")+" ("+(nested??plain)+")");
}
export function readableFormula(raw:string):string{
 if(raw.length>4000)return raw;
 let s=labeledArrow(raw.trim()).replace(/\\{1,2}([_^])/g,"$1");
 // Bounded simple groups only: unsupported/nested TeX remains visible, never guessed.
 s=s.replace(/\\{1,2}(?:text|mathrm|mathbf|operatorname)\{([^{}]{0,240})\}/g,"$1");
 s=s.replace(/\\{1,2}(?:dfrac|tfrac|frac)\{([^{}]{1,120})\}\{([^{}]{1,120})\}/g,"($1)/($2)");
 s=s.replace(/\\{1,2}sqrt\{([^{}]{1,120})\}/g,"√($1)");
 s=s.replace(/\\{1,2}(left|right)(?=[()[\]|])/g,"");
 s=s.replace(/\\{1,2}([A-Za-z]+)(?:[ \t])?/g,(m,name:string)=>Object.hasOwn(symbols,name)?symbols[name]+(/[ \t]$/.test(m)?" ":""):name==="quad"||name==="qquad"?"  ":m);
 s=s.replace(/\\{1,2}[,;:!]/g," ");
 s=s.replace(/([_^])(?:\{([^{}]{1,80})\}|([0-9A-Za-z+\-=()]))/g,(_m,mark:string,group:string|undefined,one:string|undefined)=>script(group??one??"",mark==="_"?sub:sup,mark));
 return s;
}
export function displayMathInProse(text:string,preserveStructured=false):string{
 // Preserve inline code, links and fenced code (the caller splits fences first).
 // Single dollar delimiters are conservative to avoid treating prices as math.
 const tokens=/(\x60+[^\x60\n]*\x60+|\[[^\]\n]+\]\(https?:\/\/[^)\n]+\)|\\{1,2}\[[\s\S]{0,4000}?\\{1,2}\]|\\{1,2}\([^\n]{0,4000}?\\{1,2}\)|\$\$[\s\S]{0,4000}?\$\$|\$(?![\s\d])[^$\n]{1,400}\$|\\{1,2}(?:xrightarrow|xleftarrow)\{(?:\\{1,2}text\{[^{}\n\\]{1,160}\}|[^{}\n\\]{1,160})\})/g;
 return text.replace(tokens,token=>{
  if(token.startsWith("\x60")||/^\[[^\]]+\]\(https?:\/\//.test(token))return token;
  if(/^\\{1,2}x(?:right|left)arrow\{/.test(token))return labeledArrow(token);
  const block=/^(?:\\{1,2}\[|\$\$)/.test(token);
  const inner=token.replace(/^(?:\\{1,2}[\[(]|\$\$?)/,"").replace(/(?:\\{1,2}[\])]|[$]{1,2})$/,"");
  if(preserveStructured&&parseStructuredMath(inner)){
   const canonical=inner.replace(/\s*\n\s*/g," ");
   return block?"\n\\["+canonical+"\\]\n":"\\("+canonical+"\\)";
  }
  const readable=readableFormula(inner);
  return block?"\n"+readable.replace(/\s*\n\s*/g," ")+"\n":readable;
 });
}
