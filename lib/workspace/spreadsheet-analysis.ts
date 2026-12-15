export type SheetCell={kind:"text";value:string}|{kind:"number";value:number}|{kind:"formula";formula:string;value:number};
export type SheetFunction="SUM"|"AVERAGE"|"MIN"|"MAX"|"COUNT";
export const SHEET_FUNCTIONS:readonly SheetFunction[]=["SUM","AVERAGE","MIN","MAX","COUNT"];
export const sheetColumn=(index:number)=>{let n=index+1,out="";while(n>0){n--;out=String.fromCharCode(65+n%26)+out;n=Math.floor(n/26);}return out;};
function numeric(value:string):number|null{
 // Preserve identifier-like leading zeroes and values beyond reliable Excel precision.
 if(!/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value)||value.replace(/[-.]/g,"").length>15)return null;
 const n=Number(value);return Number.isFinite(n)&&Math.abs(n)<=1e12?n:null;
}
export function sheetRows(text:string):string[][]|null{
 if(typeof text!=="string"||!text.trim()||text.length>24000||text.includes("\0"))return null;
 const rows=text.split(/\r?\n/).map(line=>line.split("\t"));
 return rows.length<=500&&rows.every(row=>row.length<=40&&row.every(v=>v.length<=1000))?rows:null;
}
function aggregate(op:SheetFunction,values:number[]):number|null{
 if(op==="COUNT")return values.length;
 if(op==="SUM")return values.reduce((a,b)=>a+b,0);
 if(!values.length)return null;
 if(op==="MIN")return Math.min(...values);
 if(op==="MAX")return Math.max(...values);
 return values.reduce((a,b)=>a+b,0)/values.length;
}
export function analyzeSheet(text:string){
 const raw=sheetRows(text);if(!raw)return null;
 const rows:SheetCell[][]=[];let blockedFormulas=0,formulaCount=0;
 const width=Math.max(...raw.map(r=>r.length));
 for(const [i,row] of raw.entries()){
  const cells:SheetCell[]=row.map((value,j)=>{
   if(i===0)return {kind:"text",value};
   const n=numeric(value);if(n!==null)return {kind:"number",value:n};
   if(value.startsWith("=")){
    const f=value.match(/^=(SUM|AVERAGE|MIN|MAX|COUNT)\(([A-Z]{1,2})([1-9]\d{0,2}):([A-Z]{1,2})([1-9]\d{0,2})\)$/i);
    if(f&&f[2].toUpperCase()===sheetColumn(j)&&f[4].toUpperCase()===sheetColumn(j)&&Number(f[3])>=2&&Number(f[3])<=Number(f[5])&&Number(f[5])<=i){
     const values=rows.slice(Number(f[3])-1,Number(f[5])).flatMap(r=>{const c=r[j];return c&&c.kind!=="text"?[c.value]:[]});
     const result=aggregate(f[1].toUpperCase() as SheetFunction,values);
     if(result!==null&&Number.isFinite(result)){formulaCount++;return {kind:"formula",formula:value.slice(1).toUpperCase(),value:result};}
    }
    blockedFormulas++;
   }
   return {kind:"text",value};
  });
  rows.push(cells);
 }
 const summaries=Array.from({length:width},(_,j)=>{
  const values=rows.slice(1).flatMap(r=>r[j]?.kind==="number"?[r[j].value]:[]);
  return {column:sheetColumn(j),label:raw[0][j]||sheetColumn(j),count:values.length,sum:aggregate("SUM",values)!,average:aggregate("AVERAGE",values),min:aggregate("MIN",values),max:aggregate("MAX",values)};
 });
 return {raw,rows,width,summaries,blockedFormulas,formulaCount};
}
export function appendSheetAggregate(text:string,operation:SheetFunction):string|null{
 if(!SHEET_FUNCTIONS.includes(operation))return null;
 const analysis=analyzeSheet(text);if(!analysis||analysis.rows.length<2||analysis.rows.length>=500||analysis.formulaCount||analysis.blockedFormulas)return null;
 const row=analysis.summaries.map((s,j)=>s.count?"="+operation+"("+sheetColumn(j)+"2:"+sheetColumn(j)+analysis.rows.length+")":"");
 if(!row.some(Boolean))return null;
 if(!row[0])row[0]=operation;
 const result=text+"\n"+row.join("\t");
 return sheetRows(result)?result:null;
}

/** Import comma-separated CSV into the bounded TSV editor. Reject cells that cannot be represented losslessly. */
export function csvToSheetText(input:string):string|null{
 if(typeof input!=="string"||input.length>96000||input.includes("\0"))return null;
 const text=input.replace(/^\uFEFF/,"");
 const rows:string[][]=[];let row:string[]=[],cell="",quoted=false,closed=false;
 const pushCell=()=>{if(cell.length>1000||/[\t\r\n]/.test(cell)||row.length>=40)return false;row.push(cell);cell="";closed=false;return true};
 const pushRow=()=>{if(!pushCell()||rows.length>=500)return false;rows.push(row);row=[];return true};
 for(let i=0;i<text.length;i++){
  const ch=text[i];
  if(quoted){if(ch==='"'){if(text[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else{if(ch==="\r"||ch==="\n"||ch==="\t")return null;cell+=ch;}continue;}
  if(ch===","){if(!pushCell())return null;continue;}
  if(ch==="\r"||ch==="\n"){if(ch==="\r"&&text[i+1]==="\n")i++;if(!pushRow())return null;continue;}
  if(closed)return null;
  if(ch==='"'){if(cell)return null;quoted=true;continue;}
  cell+=ch;
 }
 if(quoted)return null;
 if(row.length||cell||closed||!rows.length){if(!pushRow())return null;}
 const output=rows.map(r=>r.join("\t")).join("\n");
 return sheetRows(output)?output:null;
}
