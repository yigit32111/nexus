import {createElement,type ReactNode} from "react";
import {parseStructuredMath,type MathNode} from "../lib/workspace/math-structure";
function renderNode(node:MathNode,key:string):ReactNode{
 return createElement(node.tag,{key},node.text??node.children?.map((child,i)=>renderNode(child,key+"-"+i)));
}
export function MathFormula({raw,block=false}:{raw:string;block?:boolean}){
 const ast=parseStructuredMath(raw);
 if(!ast)return <span>{raw}</span>;
 const math=createElement("math",{display:block?"block":"inline","aria-label":raw},renderNode(ast,"root"));
 return block?<div className="rich-math-block">{math}</div>:<span className="rich-math-inline">{math}</span>;
}
