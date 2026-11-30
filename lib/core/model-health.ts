/** Process-local, bounded, content-free routing observations. No extra model requests. */
type Sample={latency:number;failure:number;samples:number;updated:number;blockedUntil:number};
export class ModelHealth {
 private entries=new Map<string,Sample>();
 observe(id:string,success:boolean,ms:number,now=Date.now()){
  if(!id||!Number.isFinite(ms)||ms<0)return;
  const old=this.entries.get(id);
  const previous=old&&now-old.updated<3600000?old:undefined;
  const failure=previous?0.75*previous.failure+0.25*Number(!success):Number(!success);
  const latency=previous?0.75*previous.latency+0.25*Math.min(ms,120000):Math.min(ms,120000);
  const samples=Math.min(100,(previous?.samples??0)+1);
  const blockedUntil=!success&&samples>=3&&failure>=0.6?now+60000:0;
  this.entries.delete(id);
  while(this.entries.size>=200){const k=this.entries.keys().next().value;if(k===undefined)break;this.entries.delete(k);}
  this.entries.set(id,{latency,failure,samples,updated:now,blockedUntil});
 }
 score(id:string,now=Date.now()){
  const s=this.entries.get(id);
  if(!s||now-s.updated>=3600000)return 0;
  return -Math.min(3,s.failure*4)-Math.min(2,s.latency/15000);
 }
 available(id:string,now=Date.now()){return (this.entries.get(id)?.blockedUntil??0)<=now;}
}
export const modelHealth=new ModelHealth();
