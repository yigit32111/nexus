/** Line-oriented SSE data reader for the provider and NEXUS wire formats.
 * Both emit one JSON payload per data line. Decode UTF-8 incrementally and
 * drain a final unterminated data line only on clean EOF. Never buffer unbounded input.
 */
export async function* readSseData(body:ReadableStream<Uint8Array>,maxLineChars=1_048_576):AsyncGenerator<string>{
 const reader=body.getReader();
 const decoder=new TextDecoder("utf-8",{fatal:true});
 let buffer="",ended=false;
 function payload(line:string){
  const trimmed=line.trim();
  return trimmed.startsWith("data:")?trimmed.slice(5).trim():null;
 }
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done){
    ended=true;
    buffer+=decoder.decode();
    if(buffer.length>maxLineChars)throw Error("SSE_FRAME_LIMIT");
    const last=payload(buffer);
    if(last!==null)yield last;
    return;
   }
   buffer+=decoder.decode(value,{stream:true});
   let newline:number;
   while((newline=buffer.indexOf("\n"))>=0){
    if(newline>maxLineChars)throw Error("SSE_FRAME_LIMIT");
    const line=buffer.slice(0,newline);
    buffer=buffer.slice(newline+1);
    const data=payload(line);
    if(data!==null)yield data;
   }
   if(buffer.length>maxLineChars)throw Error("SSE_FRAME_LIMIT");
  }
 }finally{
  // Cancellation of an optional/tee stream may await its other consumer. Do not
  // keep the terminal response or error blocked on that acknowledgement.
  if(!ended)void reader.cancel().catch(()=>{});
  reader.releaseLock();
 }
}
