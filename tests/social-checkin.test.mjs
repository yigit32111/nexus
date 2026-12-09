import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {standaloneCheckIn,isolateCheckIn,CHECK_IN_INSTRUCTION} from "../lib/core/greeting-context.ts";
import {automaticIntelligence} from "../lib/core/automatic-intelligence.ts";
import {resolveChatPreferences,compactCasualPromptAllowed,buildGreetingSystem} from "../lib/core/chat-system-prompt.ts";
import {isolatedSocialOutputLimit,answerOutputLimit,estimateReservation} from "../lib/core/model-policy.ts";
const scope={attachments:false,comparison:false,live:false,project:false,gem:false,custom:false,web:false,deep:false,lastUser:true};
const args={...resolveChatPreferences({style:"concise",tone:"professional"}),hasImages:false,projectContext:"",recalledHistory:"",oldHistory:"",memory:"",ragContext:""};
const turns=q=>[{role:"user",content:"Selam"},{role:"assistant",content:"Merhaba!"},{role:"user",content:q}];
test("exact check-ins use direct fast plan and no web; all scoped tasks retain context",()=>{
 for(const q of ["Nasılsın?","NASILSIN","Ne haber?","How are you doing?","Wie geht es dir?"]){
  assert.equal(standaloneCheckIn(q),true,q);
  assert.equal(isolateCheckIn(q,scope,turns(q)),true,q);
  assert.equal(isolateCheckIn(q,scope,[{role:"user",content:"Python kodu yaz"},...turns(q)]),false,q);
  for(const key of ["attachments","comparison","live","project","gem","custom","web","deep"])assert.equal(isolateCheckIn(q,{...scope,[key]:true},turns(q)),false,key);
  const p=automaticIntelligence(q,{}, {...scope,contextual:true});
  assert.equal(p.thinking,"fast",q);assert.equal(p.plannerAllowed,false,q);assert.equal(p.avoidAutomaticWeb,true,q);
  assert.equal(automaticIntelligence(q,{thinkingMode:"deep"},scope).thinking,"deep");
  assert.equal(automaticIntelligence(q,{webSearch:true},scope).forceWeb,true);
  assert.equal(automaticIntelligence(q,{}, {...scope,specialContext:true}).plannerAllowed,true);
 }
 for(const q of ["Nasılsın, önceki kodu düzelt","Nasılsın? Bugünün haberleri","Nasılsın\nselam","Ben nasılım?","Nasılsın sence?"])assert.equal(standaloneCheckIn(q),false,q);
 assert.match(CHECK_IN_INSTRUCTION,/duyguların veya yaşantın olduğunu iddia etme/);
});
test("minimal social prompt preserves substantive earlier turns and context instructions",()=>{
 const q={role:"user",content:"Nasılsın?"};
 assert.equal(compactCasualPromptAllowed(args,{greeting:true,blocked:false,messages:[q]}),true);
 assert.equal(compactCasualPromptAllowed(args,{greeting:false,blocked:false,messages:turns(q.content)}),true);
 assert.equal(compactCasualPromptAllowed(args,{greeting:false,blocked:false,messages:[{role:"user",content:"Kod yaz"},q]}),false);
 assert.equal(compactCasualPromptAllowed({...args,memory:"prior context"},{greeting:true,blocked:false,messages:[q]}),false);
 assert.match(buildGreetingSystem(args),/hal hatır/);
});
test("only isolated Luna with explicit non-reasoning token metadata gets small ceiling",()=>{
 const luna={id:"openai/gpt-5.6-luna",context:64000,vision:false,prompt:.0000002,completion:.0000012,request:0,image:0,supported:["temperature","max_tokens"],maxCompletionTokens:8192};
 assert.equal(isolatedSocialOutputLimit(luna,1024,true),256);
 assert.equal(isolatedSocialOutputLimit(luna,128,true),128);
 assert.equal(isolatedSocialOutputLimit(luna,8192,false),8192);
 for(const supported of [[],["reasoning","max_tokens"],["include_reasoning","max_completion_tokens"],["thinking","max_tokens"]])assert.equal(isolatedSocialOutputLimit({...luna,supported},1024,true),1024);
 assert.equal(isolatedSocialOutputLimit({...luna,id:"example/other"},1024,true),1024);
 const limit=isolatedSocialOutputLimit(luna,1024,true);
 assert.equal(answerOutputLimit(luna,100,limit,400000,0,false).maxCompletionTokens,256);
 assert.ok(estimateReservation(luna,100,0,false,limit)<estimateReservation(luna,100,0,false,1024));
});
test("manual catalog overlaps context without skipping price or reservation verification",()=>{
 const src=readFileSync(new URL("../app/api/chat/route.ts",import.meta.url),"utf8");
 assert.match(src,/const greeting=isolateGreeting\(latestUserQuery,greetingScope\)\|\|checkIn/);
 assert.match(src,/isolatedSocial:compactCasual&&greeting&&!webSources\.length&&!routingHint/);
 const prefetch=src.indexOf("const earlyCatalog=prefetchManualCatalog?");
 const owner=src.indexOf('const ownerChat=await timed("ownerAccess"');
 const context=src.indexOf('const contextStarted=Date.now()');
 const verify=src.indexOf("earlyCatalog!==undefined?await earlyCatalog");
 const reserve=src.indexOf("await reserveCompletion(");
 assert.ok(prefetch>=0&&owner>prefetch&&context>owner&&verify>context&&reserve>verify);
 assert.match(src,/if \(manualChoice && !verifiedFree\) return fail/);
});
