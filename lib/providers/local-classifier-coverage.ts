/** Coverage accounting for trusted local classifiers. This is not itself an approval
 * or classifier. All records must originate inside the isolated media worker. */
const hash=/^[0-9a-f]{64}$/;
export type LocalStreamCoverage={index:number;kind:"video"|"audio";units:number;channels:number};
type Evidence={stream:number;channel:number;start:number;end:number;decision:"clear"|"block"|"uncertain"};
type CoverageResult={status:"blocked"|"incomplete"|"complete_evidence";covered:number;required:number};
const integer=(x:unknown,min:number,max:number):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=min&&x<=max;
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
/** Video uses exact decoded frame ordinals; audio uses exact decoded sample offsets
 * per channel, not packet counts or duration estimates. No gaps or overlap are allowed. */
export function auditLocalClassifierCoverage(input:{sha256:string;streams:readonly LocalStreamCoverage[]},raw:unknown):CoverageResult{
 const incomplete={status:"incomplete" as const,covered:0,required:0};
 if(!hash.test(input.sha256)||!Array.isArray(input.streams)||input.streams.length<1||input.streams.length>3)return incomplete;
 const expected=new Map<string,number>();let total=0,video=0;
 for(const s of input.streams){
  if(!integer(s.index,0,2)||!["video","audio"].includes(s.kind)||!integer(s.channels,1,s.kind==="video"?1:8)||!integer(s.units,1,s.kind==="video"?1800:2880000))return incomplete;
  if(s.kind==="video")video++;
  for(let channel=0;channel<s.channels;channel++){
   const key=s.index+":"+channel;
   if(expected.has(key))return incomplete;
   expected.set(key,s.units);total+=s.units;
  }
 }
 if(video!==1||!object(raw)||raw.sha256!==input.sha256||!Array.isArray(raw.records)||raw.records.length>10000)return {...incomplete,required:total};
 const records=new Map<string,Evidence[]>();
 let blocked=false;
 for(const row of raw.records){
  if(!object(row)||!integer(row.stream,0,2)||!integer(row.channel,0,7)||!integer(row.start,0,2880000)||!integer(row.end,1,2880000)||row.end<=row.start||!["clear","block","uncertain"].includes(String(row.decision)))return {...incomplete,required:total};
  const key=row.stream+":"+row.channel,limit=expected.get(key);
  if(limit===undefined||row.end>limit)return {...incomplete,required:total};
  const stream=input.streams.find(s=>s.index===row.stream);
  if(stream?.kind==="video"&&row.end-row.start!==1)return {...incomplete,required:total};
  const list=records.get(key)??[];
  list.push({stream:row.stream,channel:row.channel,start:row.start,end:row.end,decision:row.decision as Evidence["decision"]});records.set(key,list);
  if(row.decision==="block")blocked=true;
 }
 if(blocked)return {status:"blocked",covered:0,required:total};
 let covered=0,complete=true;
 for(const [key,limit] of expected){
  let end=0;
  for(const row of (records.get(key)??[]).sort((a,b)=>a.start-b.start)){
   if(row.start!==end||row.decision!=="clear"){complete=false;break;}
   covered+=row.end-row.start;end=row.end;
  }
  if(end!==limit)complete=false;
 }
 return {status:complete&&covered===total?"complete_evidence":"incomplete",covered,required:total};
}
