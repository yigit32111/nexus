import {inspectLocalVideo} from "../lib/providers/local-media-inspector.ts";
import {MAX_VIDEO_ASSET_BYTES} from "../lib/providers/video-assets.ts";
// One request per isolated worker, bytes on stdin; only sanitized inventory on stdout.
const controller=new AbortController();
const timeout=setTimeout(()=>{controller.abort();process.stdin.destroy();},35000);
let result={status:"unavailable"};
try{
 const chunks=[];let size=0;
 for await(const chunk of process.stdin){
  if(controller.signal.aborted)throw Error("deadline");
  size+=chunk.length;
  if(size>MAX_VIDEO_ASSET_BYTES){process.stdin.destroy();throw Error("size");}
  chunks.push(chunk);
 }
 if(!controller.signal.aborted)result=await inspectLocalVideo(Buffer.concat(chunks,size),controller.signal);
}catch{/* No input or diagnostic details are returned. */}
finally{clearTimeout(timeout);}
process.stdout.write(JSON.stringify(result)+"\n");
