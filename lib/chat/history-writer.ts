import type {Chat} from "../../types/nexus";

/** Delays serialization as well as the write. The timer is never reset by a
 * token, so continuous output still gets regular crash-recovery checkpoints. */
export const HISTORY_CHECKPOINT_MS=800;

export function createHistoryWriter(
  save:(rows:readonly Chat[])=>void,
  current:()=>boolean,
  delay=HISTORY_CHECKPOINT_MS,
){
  let timer:ReturnType<typeof setTimeout>|undefined;
  let pending:readonly Chat[]|undefined;
  let last:readonly Chat[]|undefined;
  let streaming=false,closed=false;

  function flush(){
    if(timer!==undefined)clearTimeout(timer);
    timer=undefined;
    const rows=pending;
    pending=undefined;
    if(closed||!rows||!current()||rows===last)return;
    save(rows);
    last=rows;
  }

  function schedule(rows:readonly Chat[],busy:boolean,urgent=false){
    if(closed||!current())return;
    pending=rows;
    const first=busy&&!streaming;
    streaming=busy&&rows.length>0;
    if(!busy||first||urgent){flush();return;}
    if(timer===undefined)timer=setTimeout(flush,delay);
  }

  function close(){
    flush();
    closed=true;
    last=undefined;
  }
  return {schedule,flush,close};
}
