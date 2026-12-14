export const PYTHON_FILE_LIMIT=2*1024*1024;
export const PYTHON_PLOT_LIMIT=512*1024;
export type PythonDataFile={name:"data.csv"|"data.xlsx";bytes:Uint8Array};
export function validatePythonDataFile(value:unknown):value is PythonDataFile{
 if(!value||typeof value!=="object")return false;
 const v=value as Partial<PythonDataFile>;
 return (v.name==="data.csv"||v.name==="data.xlsx")&&v.bytes instanceof Uint8Array&&v.bytes.length>0&&v.bytes.length<=PYTHON_FILE_LIMIT&&(v.name!=="data.xlsx"||(v.bytes[0]===80&&v.bytes[1]===75&&v.bytes[2]===3&&v.bytes[3]===4));
}
export function validPythonPlot(value:unknown):value is Uint8Array{
 if(!(value instanceof Uint8Array)||value.length<33||value.length>PYTHON_PLOT_LIMIT)return false;
 const signature=[137,80,78,71,13,10,26,10];
 if(!signature.every((v,i)=>value[i]===v)||String.fromCharCode(...value.slice(12,16))!=="IHDR")return false;
 const view=new DataView(value.buffer,value.byteOffset,value.byteLength);
 const width=view.getUint32(16),height=view.getUint32(20);
 return view.getUint32(8)===13&&width>0&&height>0&&width<=1600&&height<=1200;
}
export function dataAnalysisSource(name:PythonDataFile["name"]){
 return "import pandas as pd\n"+(name==="data.xlsx"?'df = pd.read_excel("/data/data.xlsx", engine="calamine")':'df = pd.read_csv("/data/data.csv")')+"\nprint(df.head())\nprint(df.describe(include='all'))\n";
}
export function assembleNotebook(cells:string[]){
 if(!Array.isArray(cells)||cells.length<1||cells.length>12||cells.some(c=>typeof c!=="string"||c.includes("\0")))throw Error("cells");
 const source=cells.map((c,i)=>"# %% Cell "+(i+1)+"\n"+c).join("\n\n");
 if(source.length>12000)throw Error("size");
 return source;
}
