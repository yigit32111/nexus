const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export function stageConfig(env){
 const a=env.NEXUS_TEST_ACCOUNT_A,b=env.NEXUS_TEST_ACCOUNT_B,commit=env.NEXUS_TEST_BUILD_COMMIT;
 if(env.NEXUS_TEST_ISOLATED_ONLY!=="yes"||!uuid.test(a??"")||!uuid.test(b??"")||a.toLowerCase()===b.toLowerCase()||!/^[a-f0-9]{40}$/.test(commit??""))return null;
 return {a,b,commit,freeProvider:env.NEXUS_TEST_FREE_PROVIDER==="yes"};
}
export function stageAccount(result,id){
 return result?.status===200&&result.body?.accountId===id&&result.body?.isAdmin===false&&result.body?.plan==="free"&&result.body?.premiumEnabled===false&&result.body?.paymentsEnabled===false;
}
export const providerCases=Object.freeze([
 {id:"math",query:"17 × 23 kaçtır? Sadece sayıyı yaz.",web:false},
 {id:"link",query:"https://example.com/ bu sayfayı incele ve tek cümleyle açıkla.",web:true},
 {id:"research",query:"Fotosentez hakkında kaynaklı web araştırması yap ve iki cümleyle açıkla.",web:true},
]);
export function providerResult(test,result){
 const p=result?.body,u=p?.usage;
 const verified=result?.status===200&&p?.completionStatus==="complete"&&!p?.completionNotice&&typeof p.reply==="string"&&p.reply.trim().length>0&&p.reply.length<=12000&&typeof p.model==="string"&&/^[a-z0-9._-]+\/[a-z0-9._:-]+:free$/i.test(p.model)&&u?.estimated===false&&u?.costMicrousd===0&&u.cacheHit!==true&&u.costAnomaly!==true&&Number.isSafeInteger(u.promptTokens)&&u.promptTokens>0&&Number.isSafeInteger(u.completionTokens)&&u.completionTokens>0;
 if(!verified)return {passed:false,verifiedFreeCompletion:false};
 const sources=Array.isArray(p.webSources)?p.webSources:[];
 const usable=sources.filter(s=>typeof s?.title==="string"&&s.title.trim()&&typeof s?.url==="string"&&s.url.startsWith("https://")&&typeof s.excerpt==="string"&&s.excerpt.trim());
 const passed=test.id==="math"?/^(?:\*\*)?391(?:\*\*)?[.!]?$/u.test(p.reply.trim()):test.id==="link"?usable.some(s=>s.url==="https://example.com/"&&/example domain/i.test(s.title+" "+s.excerpt)):usable.length>0;
 return {passed,verifiedFreeCompletion:true,model:p.model,providerCostMicrousd:0,sourceCount:usable.length};
}
