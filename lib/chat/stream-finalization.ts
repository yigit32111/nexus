type SideEffect=()=>Promise<unknown>;

/** Called only after settlement and the last event. A cache write must never
 * prevent usage reporting. Keep errors free of message content and user IDs. */
export async function persistStreamEffects(effects:{contribution?:SideEffect;cache:SideEffect;health:SideEffect;usage:SideEffect}) {
  await Promise.all(Object.entries(effects).map(async ([name,write])=>{
    try { await write(); }
    catch { console.error("NEXUS STREAM PERSISTENCE FAILED",name); }
  }));
}
