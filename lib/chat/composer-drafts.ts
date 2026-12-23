import type {Chat} from "../../types/nexus";

export type ComposerDraft = {text:string; needsFiles?:true};
export type DraftBook = {account:string; entries:Map<string,ComposerDraft>};
type StoragePort = Pick<Storage,"getItem"|"setItem"|"removeItem">;
export const composerKey=(account:string)=>"nexus_composer_v1_"+account;
const MAX_ROWS=40;
const MAX_TEXT=32000;
const MAX_SIZE=256000;
const validId=(id:unknown):id is string=>typeof id==="string" && !!id && id.length<=200;

export function readComposers(storage:Pick<StoragePort,"getItem">,account:string){
  const entries=new Map<string,ComposerDraft>();
  const empty={entries,focused:""};
  if(!account)return empty;
  try{
    const raw=storage.getItem(composerKey(account));
    if(!raw || raw.length>MAX_SIZE)return empty;
    const stored=JSON.parse(raw);
    if(stored?.account!==account || !Array.isArray(stored.entries) || stored.entries.length>MAX_ROWS)return empty;
    for(const item of stored.entries){
      if(!validId(item?.id) || typeof item.text!=="string" || item.text.length>MAX_TEXT)continue;
      const needsFiles=item.needsFiles===true;
      if(item.text||needsFiles)entries.set(item.id,{text:item.text,...(needsFiles?{needsFiles:true as const}:{})});
    }
    return {entries,focused:validId(stored.focused)&&entries.has(stored.focused)?stored.focused:""};
  }catch{return empty}
}

// Newest edits first. Never truncate a prompt or serialize unrelated chat,
// attachment or account fields. Overflow stays in memory with a visible warning.
export function persistComposers(storage:StoragePort,book:DraftBook,active:string){
  const {account,entries}=book;
  if(!account)return false;
  const key=composerKey(account);
  const rows:string[]=[];
  const focused=entries.has(active)&&validId(active)?active:"";
  const prefix=JSON.stringify({account,focused}).slice(0,-1)+',"entries":[';
  let length=prefix.length+2;
  for(const [id,draft] of entries){
    if(rows.length===MAX_ROWS)break;
    if(!validId(id)||draft.text.length>MAX_TEXT)continue;
    const item=JSON.stringify({id,text:draft.text,needsFiles:draft.needsFiles===true||undefined});
    if(length+item.length+1>MAX_SIZE)continue;
    rows.push(item);
    length+=item.length+1;
  }
  try{
    if(rows.length)storage.setItem(key,prefix+rows.join(",")+"]}");
    else storage.removeItem(key);
    return rows.length===entries.size;
  }catch{
    // A quota error on one long prompt should not evict unrelated drafts.
    // Keep only unchanged rows. Never revive a sent or discarded prompt.
    const prior=readComposers(storage,account);
    const retained=Array.from(prior.entries).filter(([id,draft])=>{
      const current=entries.get(id);
      return current?.text===draft.text && current.needsFiles===draft.needsFiles;
    });
    if(retained.length===prior.entries.size)return false;
    if(retained.length){
      try{
        storage.setItem(key,JSON.stringify({account,focused:"",entries:retained.map(([id,draft])=>({id,...draft}))}));
        return false;
      }catch{/* Even the smaller snapshot did not fit. */}
    }
    try{storage.removeItem(key)}catch{/* Storage disabled. */}
    return false;
  }
}

export function changeDraft(book:DraftBook,account:string,id:string,change:(draft:ComposerDraft)=>ComposerDraft):DraftBook{
  if(!account||account!==book.account||!id)return book;
  const current=book.entries.get(id)??{text:""};
  const next=change(current);
  if(current.text===next.text && current.needsFiles===next.needsFiles)return book;
  const entries=new Map(book.entries);
  entries.delete(id);
  if(next.text || next.needsFiles)return {account,entries:new Map([[id,next],...entries])};
  return {account,entries};
}

export function transferDraft(book:DraftBook,account:string,from:string,to:string,expected:string){
  const source=book.entries.get(from);
  if(!account||book.account!==account||!to||!from||!expected||source?.text!==expected||
     source.needsFiles||book.entries.has(to))return book;
  const entries=new Map(book.entries);
  entries.delete(from);
  return {account,entries:new Map([[to,source],...entries])};
}

// A first empty conversation may not have a cloud row yet. Only retain its
// existing shell, never create a conversation based on untrusted draft data.
export function retainUnsentShell(chat:Chat,entries:ReadonlyMap<string,ComposerDraft>){
  return entries.has(chat.id) && chat.cloudVersion===undefined && !chat.localReason &&
    chat.messages.every(m=>m.id==="intro"&&m.role==="assistant");
}
