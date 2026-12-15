import type {analyzeSheet} from "./spreadsheet-analysis.ts";
type Sheet=NonNullable<ReturnType<typeof analyzeSheet>>;
export type ChartOrder="row"|"ascending"|"descending";
export const CHART_PAGE_SIZE=40;
export type SheetPoint={row:number;label:string;value:number};
export function buildSheetSeries(sheet:Sheet,valueColumn:number,labelColumn:number,query="",order:ChartOrder="row"){
 if(!Number.isInteger(valueColumn)||valueColumn<0||valueColumn>=sheet.width||!Number.isInteger(labelColumn)||labelColumn< -1||labelColumn>=sheet.width)return null;
 const filter=query.trim().slice(0,100).toLocaleLowerCase();
 const points:SheetPoint[]=[];let missing=0,formulaRows=0,filtered=0;
 for(let i=1;i<sheet.rows.length;i++){
  const row=sheet.rows[i],cell=row[valueColumn];
  const label=(labelColumn===-1?String(i+1):sheet.raw[i]?.[labelColumn]?.trim()||String(i+1));
  if(filter&&!label.toLocaleLowerCase().includes(filter)){filtered++;continue;}
  if(cell?.kind==="formula"){formulaRows++;continue;}
  if(cell?.kind!=="number"){missing++;continue;}
  points.push({row:i+1,label:label.slice(0,120),value:cell.value});
 }
 if(order==="ascending"||order==="descending")points.sort((a,b)=>(order==="ascending"?a.value-b.value:b.value-a.value)||a.row-b.row);
 const values=points.map(p=>p.value),sorted=[...values].sort((a,b)=>a-b),count=values.length;
 const sum=values.reduce((a,b)=>a+b,0),average=count?sum/count:null;
 const median=count?(count%2?sorted[(count-1)/2]:(sorted[count/2-1]+sorted[count/2])/2):null;
 const min=count?sorted[0]:null,max=count?sorted[count-1]:null;
 return {points,missing,formulaRows,filtered,count,sum,average,median,min,max};
}
export function chartPage(points:readonly SheetPoint[],requested:number){
 const pageCount=Math.max(1,Math.ceil(points.length/CHART_PAGE_SIZE));
 const page=Number.isInteger(requested)?Math.min(pageCount-1,Math.max(0,requested)):0;
 return {page,pageCount,points:points.slice(page*CHART_PAGE_SIZE,(page+1)*CHART_PAGE_SIZE)};
}
/** Zero is included so that positive and negative bars have a common honest baseline. */
export function chartDomain(min:number|null,max:number|null){
 const low=Math.min(0,min??0),high=Math.max(0,max??0);
 return low===high?{low:0,high:1}:{low,high};
}
export function chartPosition(value:number,domain:{low:number;high:number}){
 return Math.max(0,Math.min(1,(value-domain.low)/(domain.high-domain.low)));
}
