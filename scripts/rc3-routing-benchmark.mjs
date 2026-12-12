// Public pricing metadata only. No inference requests, tokens, or user content.
import {cases} from "./rc3-quality-cases.mjs";
import {parseFreeCatalog, OPENROUTER_BASE} from "../lib/core/free-catalog.ts";
import {routingTask} from "../lib/core/plans.ts";
import {automaticIntelligence} from "../lib/core/automatic-intelligence.ts";
import {chooseModel,isFreeModel} from "../lib/core/model-policy.ts";
const response=await fetch(OPENROUTER_BASE+"/models",{redirect:"error",signal:AbortSignal.timeout(15000)});
if(!response.ok)throw Error("Public catalog HTTP "+response.status);
const catalog=parseFreeCatalog(await response.json(),Date.now(),true);
if(!catalog.length)throw Error("No eligible models");
const results=cases.map(({prompt,task,context,...meta})=>{
 const tokens=Math.ceil((prompt.length+(context?.length||0))/3)+100;
 const route=routingTask(prompt,0,tokens);
 const {plannerAllowed}=automaticIntelligence(prompt,{},{attachments:false,comparison:false,live:false,contextual:!!context});
 const pick=models=>chooseModel(models,"auto","",prompt,0,tokens);
 const first=pick(catalog);
 const next=pick(catalog.filter(m=>m.id!==first?.id));
 return {...meta,prompt,context,task,route,match:task===route,plannerAllowed,selected:first?.id,alternate:next?.id,
  bothFree:!!first&&!!next&&isFreeModel(first)&&isFreeModel(next)};
});
console.log(JSON.stringify({catalog:catalog.map(m=>m.id),results},null,2));
