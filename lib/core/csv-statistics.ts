const COLUMN_LIMIT=12;
const REPORT_LIMIT=2300;
type Column={numeric:number;missing:number;other:number;sum:number;correction:number;min:number;max:number};
export class CsvStatistics {
 private columns:Column[]=[];
 private header:string[]=[];
 private records=0;
 private width=0;
 private readonly delimiter:","|";";
 constructor(delimiter:","|";"){this.delimiter=delimiter;}
 add(row:readonly string[]){
  if(!this.records){
   this.width=row.length;this.header=row.slice(0,COLUMN_LIMIT).map(s=>s.slice(0,48));
   this.columns=this.header.map(()=>({numeric:0,missing:0,other:0,sum:0,correction:0,min:Infinity,max:-Infinity}));
   this.records++;return;
  }
  this.records++;
  for(const [i,c] of this.columns.entries()){
   let raw=(row[i]??"").trim();
   if(!raw){c.missing++;continue;}
   if(this.delimiter===";")raw=raw.replace(",",".");
   if(!/^[+-]?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?$/.test(raw)){c.other++;continue;}
   const n=Number(raw);
   if(!Number.isFinite(n)||Math.abs(n)>1e100){c.other++;continue;}
   c.numeric++;c.min=Math.min(c.min,n);c.max=Math.max(c.max,n);
   const next=c.sum+n;
   c.correction+=Math.abs(c.sum)>=Math.abs(n)?(c.sum-next)+n:(n-next)+c.sum;
   c.sum=next;
  }
 }
 chartBars(){return this.columns.map((c,i)=>({label:"Sütun "+(i+1),value:c.numeric}));}
 report():string{
  const lines:string[]=[];let length=0;
  const fmt=(n:number)=>Number(n.toPrecision(12));
  for(const [i,c] of this.columns.entries()){
   const sum=c.sum+c.correction;
   const stats=c.numeric?{toplam:fmt(sum),ortalama:fmt(sum/c.numeric),min:fmt(c.min),max:fmt(c.max)}:{};
   const line=JSON.stringify({sutun:i+1,baslik:this.header[i],sayisal:c.numeric,eksik:c.missing,diger:c.other,...stats});
   if(length+line.length+1>REPORT_LIMIT)break;
   lines.push(line);length+=line.length+1;
  }
  return "Sunucu hesaplaması: ilk kayıt başlık varsayıldı; sonraki "+Math.max(0,this.records-1)+" kaydın ilk "+lines.length+"/"+this.width+" sütunu özetlendi. Yalnızca açık ondalık sayılar (noktalı virgül ayracında ondalık virgül de) dahil; formül, binlik ayırıcı ve diğer metinler dahil değil. Sayısal sonuçlar yaklaşık.\n"+lines.join("\n");
 }
}
