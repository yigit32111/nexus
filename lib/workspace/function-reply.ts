import type {Message} from "../../types/nexus.ts";
import {compileExpression} from "./math-studio.ts";

// Reject partial matches: a graph alone must never replace an explanation,
// a second task or a question about a different expression.
export function functionExpression(raw:string):string|null{
  if(!raw.trim()||raw.length>360||/[\r\n]/.test(raw))return null;
  const request=raw.trim().toLocaleLowerCase("tr").replaceAll("ı","i")
    .normalize("NFD").replace(/\p{M}/gu,"").replaceAll("²","^2").replaceAll("³","^3")
    .replaceAll("−","-").replace(/\s+/g," ").replace(/[.!?]+$/,"");
  const suffix=request.match(/^(?:lutfen |bana )?(.+?) (?:fonksiyonunun |fonksiyonu |parabolunun )?grafi(?:gini|k|gi) (?:ciz|goster|olustur|cizer misin)$/);
  const prefix=request.match(/^(?:please )?(?:plot|graph|draw (?:the )?graph of|grafigini ciz)\s*:?\s+(.+)$/);
  const text=(suffix??prefix)?.[1].replace(/^(?:f\s*\(x\)|y)\s*=\s*/,"").trim();
  if(!text||!text.includes("x"))return null;
  const expression=text.replace(/(\d)\s*(?=x|\()/g,"$1*");
  try{compileExpression(expression);return expression;}catch{return null;}
}
export function functionReply(raw:string){
  const expression=functionExpression(raw);
  return expression?"f(x) = "+expression:null;
}

// A formula embedded in prose or returned for an unrelated task is not a plot.
export function graphForReply(previous:Message|null|undefined,message:Message){
  if(previous?.role!=="user"||message.role!=="assistant"||!message.content.startsWith("f(x) = "))return null;
  return functionReply(previous.content)===message.content?message.content.slice("f(x) = ".length):null;
}
