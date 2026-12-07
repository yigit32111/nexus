const LIMIT=6,REPORT_LIMIT=650;
type Column={count:number;formula:number;sum:number;correction:number;min:number;max:number};
export class XlsxStatistics{
 private columns=new Map<string,Column>();
 private seen=new Set<string>();
 private omitted=false;
 add(ref:string,type:string,value:string,formula:boolean){
  const col=ref.match(/^[A-Z]{1,3}/)?.[0];
  if(!col)return;
  if(this.seen.has(ref))throw Error("Duplicate cell reference");
  this.seen.add(ref);
  if(!this.columns.has(col)){
   if(this.columns.size>=LIMIT){this.omitted=true;return;}
   this.columns.set(col,{count:0,formula:0,sum:0,correction:0,min:Infinity,max:-Infinity});
  }
  const c=this.columns.get(col)!;
  if(formula){c.formula++;return;}
  if(type!=="n"||!(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value.trim())))return;
  const n=Number(value);
  if(!Number.isFinite(n)||Math.abs(n)>1e100)return;
  c.count++;c.min=Math.min(c.min,n);c.max=Math.max(c.max,n);
  const next=c.sum+n;
  c.correction+=Math.abs(c.sum)>=Math.abs(n)?(c.sum-next)+n:(n-next)+c.sum;
  c.sum=next;
 }
 chartBars(){return Array.from(this.columns,([label,c])=>({label,value:c.count}));}
 report(){
  const lines:string[]=[];let length=0,limited=this.omitted;
  const fmt=(n:number)=>Number(n.toPrecision(12));
  for(const [col,c] of this.columns){
   const sum=c.sum+c.correction;
   const line=JSON.stringify({sutun:col,sayisal:c.count,formulHaric:c.formula,...(c.count?{toplam:fmt(sum),ortalama:fmt(sum/c.count),min:fmt(c.min),max:fmt(c.max)}:{})});
   if(length+line.length+1>REPORT_LIMIT){limited=true;break;}
   lines.push(line);length+=line.length+1;
  }
  return "Sunucu özeti (yaklaşık, yalnızca sayısal hücreler; formüller hariç; "+lines.length+" sütun"+(limited?", diğer sütunlar özetlenmedi":"")+"): \n"+lines.join("\n");
 }
}
