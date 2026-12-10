import {healthCacheTransport} from "./shared-model-health.ts";
import {readAutoHealth,writeAutoHealth,validHealthMember} from "./auto-health-commands.ts";

/** Shared cooldowns supplement the existing latency/reliability ranking.
 * Resolve locally on Redis failure; successful reads never shorten a live hold. */
export class AutoHealthStore {
 private deadlines=new Map<string,number>();
 private pending=new Map<string,number>();
 private reading?:Promise<void>;
 private nextRead=0;
 private offlineUntil=0;
 private readonly transport:ReturnType<typeof healthCacheTransport>;
 private readonly key:string;
 constructor(transport:ReturnType<typeof healthCacheTransport>,key:string){this.transport=transport;this.key=key;}
 blocked(member:string,now=Date.now()){return (this.deadlines.get(member)??0)>now;}
 private remember(member:string,until:number){
  this.deadlines.set(member,Math.max(this.deadlines.get(member)??0,until));
 }
 private async publish(member:string,ms:number,mode:"failure"|"hold"){
  const raw=await this.transport?.command(["EVAL",writeAutoHealth,"2",this.key,this.key+":"+member,member,String(ms),mode],100);
  const ttl=typeof raw==="string"?Number(raw):0;
  if(!Number.isInteger(ttl)||ttl<1||ttl>3600000){this.offlineUntil=Date.now()+2000;return false;}
  this.remember(member,Date.now()+ttl);
  return true;
 }
 async hold(member:string,ms:number,mode:"failure"|"hold"="hold"){
  if(!validHealthMember(member)||!Number.isSafeInteger(ms)||ms<1||ms>3600000)return;
  const now=Date.now(),until=now+ms;
  this.remember(member,until);
  if(!this.transport)return;
  this.pending.set(member,Math.max(until,this.pending.get(member)??0));
  if(now>=this.offlineUntil&&await this.publish(member,ms,mode)&&this.pending.get(member)===until)this.pending.delete(member);
 }
 async refresh(){
  if(this.reading)return this.reading;
  const now=Date.now();
  if(now<this.nextRead||now<this.offlineUntil)return;
  for(const map of [this.deadlines,this.pending])for(const [member,until] of map)if(until<=now)map.delete(member);
  this.nextRead=now+1000;
  if(!this.transport)return;
  this.reading=this.load().finally(()=>{this.reading=undefined;});
  return this.reading;
 }
 private async load(){
  const raw=await this.transport!.command(["EVAL",readAutoHealth,"1",this.key],100);
  try{
   if(typeof raw!=="string")throw Error();
   const rows=JSON.parse(raw);
   // Redis cjson encodes an empty Lua table as {}.
   if(!Array.isArray(rows)&&raw!=="{}")throw Error();
   const now=Date.now();
   for(const row of Array.isArray(rows)?rows:[]){
    if(Array.isArray(row)&&validHealthMember(row[0])&&Number.isSafeInteger(row[1])&&row[1]>0&&row[1]<=3600000)this.remember(row[0],now+row[1]);
   }
   // Replay remaining time only. A lost acknowledgement must not double the backoff.
   await Promise.all([...this.pending].slice(0,4).map(async ([member,until])=>{
    const left=until-Date.now();
    if(left>0&&await this.publish(member,left,"hold")&&this.pending.get(member)===until)this.pending.delete(member);
   }));
  }catch{this.offlineUntil=Date.now()+2000;}
 }
}
const transport=healthCacheTransport(process.env);
const namespace=transport?.sign("auto:"+ (process.env.OPENROUTER_API_KEY||process.env.AI_API_KEY||"default"));
export const autoHealth=new AutoHealthStore(transport,"nexus:auto-health:v1:{"+namespace+"}");
