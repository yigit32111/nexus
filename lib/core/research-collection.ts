import type {SearchResult} from "./chat-web-research.ts";
/** Collect each completed provider independently, even when another transport
 * ignores cancellation. A global request cancellation discards all results.
 * Only the fixed provider tasks supplied by the caller are considered. */
export function collectResearchGroups(tasks:readonly Promise<SearchResult[]>[],deadline:AbortSignal,request:AbortSignal,sufficient?:(rows:SearchResult[])=>boolean):Promise<SearchResult[][]>{
 if(request.aborted||deadline.aborted){for(const task of tasks)void task.catch(()=>{});return Promise.resolve([]);}
 return new Promise(resolve=>{
  const results:Array<SearchResult[]|undefined>=new Array(tasks.length);
  let remaining=tasks.length,finished=false;
  const finish=()=>{
   if(finished)return;finished=true;
   deadline.removeEventListener("abort",finish);
   request.removeEventListener("abort",finish);
   resolve(request.aborted?[]:results.filter((rows):rows is SearchResult[]=>Array.isArray(rows)));
  };
  deadline.addEventListener("abort",finish,{once:true});
  request.addEventListener("abort",finish,{once:true});
  if(!remaining){finish();return;}
  tasks.forEach((task,i)=>{void task.then(rows=>{
   if(!finished&&!deadline.aborted&&!request.aborted&&Array.isArray(rows)){
    const group=rows.slice(0,40);
    results[i]=group;
    if(sufficient?.(group))finish();
   }
  },()=>{}).finally(()=>{remaining--;if(!remaining)finish();});});
  if(deadline.aborted||request.aborted)finish();
 });
}

export async function collectResearchSources(tasks:readonly Promise<SearchResult[]>[],deadline:AbortSignal,request:AbortSignal){return (await collectResearchGroups(tasks,deadline,request)).flat();}
