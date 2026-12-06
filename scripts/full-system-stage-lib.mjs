const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export function stageConfig(env){
 const a=env.NEXUS_TEST_ACCOUNT_A,b=env.NEXUS_TEST_ACCOUNT_B,commit=env.NEXUS_TEST_BUILD_COMMIT;
 if(env.NEXUS_TEST_ISOLATED_ONLY!=="yes"||!uuid.test(a??"")||!uuid.test(b??"")||a.toLowerCase()===b.toLowerCase()||!/^[a-f0-9]{40}$/.test(commit??""))return null;
 const providerOnly=env.NEXUS_TEST_STAGE_MODE==="provider";
 const freeProvider=env.NEXUS_TEST_FREE_PROVIDER==="yes";
 if(providerOnly&&!freeProvider)return null;
 if(env.NEXUS_TEST_STAGE_MODE!==undefined&&!["all","provider"].includes(env.NEXUS_TEST_STAGE_MODE))return null;
 return {a,b,commit,freeProvider,providerOnly};
}
export function stageAccount(result,id){
 return result?.status===200&&result.body?.accountId===id&&result.body?.isAdmin===false&&result.body?.plan==="free"&&result.body?.premiumEnabled===false&&result.body?.paymentsEnabled===false;
}
export const providerCases=Object.freeze([
 {id:"math",query:"17 × 23 kaçtır? Sadece sayıyı yaz.",web:false},
 {id:"link",query:"https://example.com/ bu sayfayı incele ve tek cümleyle açıkla.",web:true},
 {id:"turkish",query:"İngilizce 'Good morning' ifadesini Türkçeye çevir. Yalnızca çeviriyi yaz.",web:false},
 {id:"code",query:"Python kodunun ekrana yazdırdığı sonucu bul: print(sum([2, 4, 6, 8])). Yalnızca çıktıyı yaz.",web:false},
 {id:"stream",query:"Bir üçgenin iç açılarının toplamını derece cinsinden yaz. Yalnızca sayı yaz.",web:false,stream:true},
 {id:"research",query:"Fotosentez hakkında kaynaklı web araştırması yap ve iki cümleyle açıkla.",web:true},
]);
/** Decode the bounded, fully received SSE response. No client-side first-token timing claim. */
export function stageStreamPayload(text){
 if(typeof text!=="string"||text.length>256000)return null;
 const p={reply:""};let done=false,modelSeen=false,statusSeen=false,usageSeen=false,contentFrames=0;
 try{
  for(const raw of text.split(/\r?\n/)){
   const line=raw.trim();
   if(!line)continue;
   if(!line.startsWith("data:")||done)return null;
   const frame=line.slice(5).trim();
   if(frame==="[DONE]"){done=true;continue;}
   const e=JSON.parse(frame);
   if(!e||typeof e!=="object")return null;
   switch(e.type){
    case "response_model":if(modelSeen)return null;modelSeen=true;p.model=e.model;break;
    case "content":if(statusSeen||typeof e.text!=="string")return null;p.reply+=e.text;contentFrames++;if(p.reply.length>12000)return null;break;
    case "completion_status":if(statusSeen)return null;statusSeen=true;p.completionStatus=e.status;break;
    case "completion_notice":p.completionNotice=true;break;
    case "usage":if(usageSeen)return null;usageSeen=true;p.usage=e.usage;break;
    case "web_sources":p.webSources=e.sources;break;
   }
  }
 }catch{return null;}
 if(!done||!modelSeen||!statusSeen||!usageSeen||!contentFrames||p.model!==p.usage?.model)return null;
 return p;
}
export function providerResult(test,result){
 const p=result?.body,u=p?.usage;
 const verified=result?.status===200&&p?.completionStatus==="complete"&&!p?.completionNotice&&typeof p.reply==="string"&&p.reply.trim().length>0&&p.reply.length<=12000&&typeof p.model==="string"&&/^[a-z0-9._-]+\/[a-z0-9._:-]+:free$/i.test(p.model)&&u?.estimated===false&&u?.costMicrousd===0&&u.cacheHit!==true&&u.costAnomaly!==true&&Number.isSafeInteger(u.promptTokens)&&u.promptTokens>0&&Number.isSafeInteger(u.completionTokens)&&u.completionTokens>0;
 if(!verified){
  // Fixed diagnostic labels only: no response bodies, model text, URLs or credentials.
  const failures=[];
  if(result?.status!==200)failures.push("http_status");
  if(!p||typeof p!=="object")failures.push("missing_payload");
  if(p?.completionStatus!=="complete")failures.push("completion_not_verified");
  if(p?.completionNotice)failures.push("completion_notice");
  if(typeof p?.reply!=="string"||!p.reply.trim()||p.reply.length>12000)failures.push("invalid_reply");
  if(typeof p?.model!=="string"||!(/^[a-z0-9._-]+\/[a-z0-9._:-]+:free$/i.test(p.model)))failures.push("free_model_not_verified");
  if(u?.estimated!==false)failures.push("usage_not_verified");
  if(u?.costMicrousd!==0)failures.push("zero_cost_not_verified");
  if(u?.cacheHit===true)failures.push("cached_response");
  if(u?.costAnomaly===true)failures.push("cost_anomaly");
  if(!Number.isSafeInteger(u?.promptTokens)||u.promptTokens<=0||!Number.isSafeInteger(u?.completionTokens)||u.completionTokens<=0)failures.push("token_counts_not_verified");
  const sourceCount=Array.isArray(p?.webSources)?Math.min(100,p.webSources.length):0;
  const selectedModel=typeof p?.model==="string"&&p.model.length<=180&&/^[a-z0-9._-]+\/[a-z0-9._:-]+$/i.test(p.model)?p.model:undefined;
  const status=["complete","length","interrupted","filtered","stopped"].includes(p?.completionStatus)?p.completionStatus:undefined;
  const count=v=>Number.isSafeInteger(v)&&v>=0&&v<=1000000000?v:undefined;
  return {passed:false,verifiedFreeCompletion:false,failures,sourceCount,selectedModel,completionStatus:status,reportedCostMicrousd:count(u?.costMicrousd),promptTokens:count(u?.promptTokens),completionTokens:count(u?.completionTokens),serverLatencyMs:count(u?.latencyMs),...(Number.isInteger(result?.status)&&result.status>=100&&result.status<=599?{httpStatus:result.status}:{})};
 }
 const sources=Array.isArray(p.webSources)?p.webSources:[];
 const usable=sources.filter(s=>typeof s?.title==="string"&&s.title.trim()&&typeof s?.url==="string"&&s.url.startsWith("https://")&&typeof s.excerpt==="string"&&s.excerpt.trim());
 const answer=p.reply.trim().replace(/^\*\*(.*?)\*\*$/u,"$1").trim();
 const score={
  math:()=>/^391[.!]?$/u.test(answer),
  link:()=>usable.some(s=>s.url==="https://example.com/"&&/example domain/i.test(s.title+" "+s.excerpt)),
  research:()=>usable.length>0,
  turkish:()=>/^günaydın[.!]?$/iu.test(answer.toLocaleLowerCase("tr-TR")),
  code:()=>/^20[.!]?$/u.test(answer),
  stream:()=>result.transport==="sse"&&/^180(?:°| derece)?[.!]?$/iu.test(answer),
 };
 const passed=Object.hasOwn(score,test.id)&&score[test.id]();
 const ms=v=>Number.isSafeInteger(v)&&v>=0&&v<=600000?v:undefined;
 return {passed,verifiedFreeCompletion:true,model:p.model,providerCostMicrousd:0,promptTokens:u.promptTokens,completionTokens:u.completionTokens,sourceCount:usable.length,serverLatencyMs:ms(u.latencyMs),serverFirstTokenMs:ms(u.firstTokenMs),transport:result.transport??"json"};

}
