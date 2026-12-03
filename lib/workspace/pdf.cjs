const PdfPrinter=require("pdfmake");
const fonts=require("pdfmake/build/vfs_fonts.js");
const {documentBlocks}=require("./document-blocks.cjs");
async function createPdf(text,title="NEXUS Belgesi",structured=false){
 const blocks=documentBlocks(text,structured);
 const content=blocks.map(block=>{
  if(block.kind==="heading")return {text:block.text,fontSize:Math.max(12,19-block.level),bold:true,margin:[0,8,0,5]};
  if(block.kind==="list")return {ul:block.items,margin:[0,0,0,6]};
  return {text:block.text||" ",margin:[0,0,0,3]};
 });
 const vfs=fonts.pdfMake?.vfs||fonts;
 const font=(name)=>Buffer.from(vfs[name],"base64");
 const printer=new PdfPrinter({Roboto:{normal:font("Roboto-Regular.ttf"),bold:font("Roboto-Medium.ttf"),italics:font("Roboto-Italic.ttf"),bolditalics:font("Roboto-MediumItalic.ttf")}});
 const doc=printer.createPdfKitDocument({pageSize:"A4",pageMargins:[44,48,44,52],info:{title:String(title).slice(0,100),creator:"NEXUS"},defaultStyle:{font:"Roboto",fontSize:11,lineHeight:1.2},content:[{text:String(title).slice(0,100),fontSize:20,bold:true,margin:[0,0,0,16]},...content],footer:(page,total)=>({text:page+" / "+total,alignment:"right",margin:[0,14,44,0],fontSize:9,color:"#64748b"})});
 return new Promise((resolve,reject)=>{let size=0;const chunks=[];doc.on("data",chunk=>{size+=chunk.length;if(size>12*1024*1024){doc.destroy();reject(Error("PDF too large"));return;}chunks.push(chunk)});doc.on("end",()=>resolve(Buffer.concat(chunks)));doc.on("error",reject);doc.end()});
}
module.exports={createPdf};
