import {coalesceSearch,localEvidenceTTL,searchInProgress} from "../core/research-scope";
import {searchPolicy} from "../core/research-provider";
import {unsafeEvidence} from "../core/evidence-safety";
import {planResearch,nextResearchQuery,missingEvidence,researchLimits} from "../core/research-plan";
import "server-only";
import type {automaticIntelligence} from "../core/automatic-intelligence";
import {integratedSearch,type IntegratedResearch} from "../core/integrated-web-search";
import {followupQuery,mergeEvidence,searchEvidenceCache} from "../core/research-intelligence";
import type {distributedResearchCache} from "../core/distributed-research-cache";
import { safeResearchUrl, type WebSource } from "../core/web-source";
import { discoverUefaSquad } from "../core/uefa-squad";
import {nativeResearch} from "../core/native-research";
type SearchOptions={
 research:IntegratedResearch;intelligence:ReturnType<typeof automaticIntelligence>;
 signal:AbortSignal;userId:string;cacheKey:string;useCache:boolean;
 sharedEvidence?:ReturnType<typeof distributedResearchCache>;
 onNative?:Parameters<typeof nativeResearch>[5];
 allowNative:boolean;reserve:()=>Promise<boolean>;
};

/** The caller has reserved the initial request and checked account/cache scope.
 * Secondary passes only receive a public query and their own quota callback. */
export async function gatherEvidence({research,intelligence,userId,signal,cacheKey,useCache,sharedEvidence,allowNative,onNative,reserve}:SearchOptions){
  const caller=signal;
  let considered=0,confirmedEmpty=false,providerError=false;
  const observe=research.observe;
  const stable=!!research.mode&&!!sharedEvidence&&!research.fresh&&!research.newsWindow;
  const count=research.onCandidates;
  const policy=research.mode?(research.policy??searchPolicy(process.env)):undefined;
  if(policy&&!policy.allowNative)allowNative=false;
  if(research.mode)research={...research,policy,onEmpty:()=>{confirmedEmpty=true;},
    observe:sample=>{providerError||=sample.failed;observe?.(sample);},onCandidates:(n,d)=>{considered+=n;count?.(n,d);}};
  if(research.mode)signal=AbortSignal.any([signal,AbortSignal.timeout(researchLimits[research.mode].deadline)]);
  // Official squad lookup is independent and already behind the initial quota gate.
  const rosterRead=research.topic==="squad"&&!signal.aborted
   ?discoverUefaSquad(research.query,signal).catch(()=>null):null;
  let researchPasses=0;
  const cached=useCache?(searchEvidenceCache.get(userId,cacheKey,Date.now(),stable&&searchInProgress(userId,cacheKey))??await sharedEvidence?.get()):undefined;
  const sourceCacheHit=Boolean(cached);
  if(!cached)researchPasses++;
  let webSources:WebSource[] = cached ?? (useCache&&research.mode
    ?await coalesceSearch(userId,cacheKey,signal,s=>integratedSearch(research,s))
    :await integratedSearch(research,signal));
  if(research.mode&&!cached&&intelligence.publicShort&&intelligence.multiStep&&!research.newsWindow&&research.topic==="general"){
    const plan=planResearch(research.query,research.mode);
    let remaining=plan.candidates-Math.max(considered,webSources.length);
    const attempted=[research.query];
    while(attempted.length<plan.rounds){
      if(signal.aborted||remaining<=0||!missingEvidence(research.query,webSources,research.fresh))break;
      const query=nextResearchQuery(plan,webSources,attempted);
      if(!query||!await reserve().catch(()=>false)||signal.aborted)break;
      attempted.push(query);
      researchPasses++;
      // Later rounds use only public non-keyed adapters. Never automatically replay a paid search.
      const next={...research,query,candidateLimit:remaining};
      const run=(s:AbortSignal)=>!providerError&&researchPasses<=(policy?.keyedRounds??0)?integratedSearch(next,s):integratedSearch(next,s,fetch,"","",false);
      const more=await (useCache?coalesceSearch(userId,JSON.stringify([cacheKey,query]),signal,run):run(signal)).catch(()=>[]);
      remaining=Math.min(remaining-more.length,plan.candidates-considered);
      webSources=mergeEvidence(webSources,more,research.query,research.fresh,research.manual===true);
      if(!more.length)break;
    }
  }
  if(!research.mode && !cached && intelligence.multiStep && (intelligence.enabled||research.manual) && intelligence.publicShort && !signal.aborted){
    const next=research.newsWindow?null:followupQuery(research.query,webSources);
    if(next && (webSources.length>0||!process.env.NEXUS_NATIVE_SEARCH_KEY||!process.env.NEXUS_NATIVE_SEARCH_MODEL) && await reserve()){
      researchPasses++;
      const second=await integratedSearch({...research,query:next},signal).catch(()=>[]);
      webSources=mergeEvidence(webSources,second,research.query,research.fresh,research.manual===true);
    }
  }
  if(useCache&&!cached&&!signal.aborted){
    // Only a second reader of an active refresh can see a stale definition.
    // Empty evidence from transport failures must not hide working fallbacks.
    const negative=research.mode&&confirmedEmpty&&!providerError&&!(allowNative&&process.env.NEXUS_NATIVE_SEARCH_KEY&&process.env.NEXUS_NATIVE_SEARCH_MODEL)&&researchPasses===1&&!webSources.length;
    searchEvidenceCache.put(userId,cacheKey,webSources,Date.now(),research.mode?localEvidenceTTL(research.query):undefined,
      negative?"confirmed-empty":stable?"stable":undefined);
    await sharedEvidence?.put(webSources);
  }
  if (rosterRead) {
    const roster = await rosterRead;
    if(roster) {
      const url=safeResearchUrl(roster.match(/https:\/\/[^\s)]+/)?.[0]);
      if(url) webSources=[{title:"UEFA resmî kadro kaydı",url,excerpt:roster.slice(0,1000),coverage:"UEFA kadro kaydı",publisherHost:new URL(url).hostname},...webSources.filter(s=>s.url!==url)].slice(0,6);
    }
  }
  // Native fallback only for an already privacy-checked public query, never chat history or strict date windows.
  if(!cached&&!webSources.length&&intelligence.publicShort&&allowNative&&researchPasses<2&&!research.newsWindow&&!signal.aborted&&process.env.NEXUS_NATIVE_SEARCH_KEY&&process.env.NEXUS_NATIVE_SEARCH_MODEL
    &&await reserve().catch(()=>false)){
    researchPasses++;
    webSources=await nativeResearch(research.query,signal,fetch,undefined,undefined,onNative);
  }
  return {webSources:caller.aborted?[]:webSources.filter(row=>!unsafeEvidence(row)),sourceCacheHit,researchPasses};
}
