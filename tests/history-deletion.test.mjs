import test from "node:test";
import assert from "node:assert/strict";
import {confirmedMissingChats,removeConfirmedChats,validCompleteChatIndex} from "../lib/chat/history-deletion.ts";
const chat=(id,cloudVersion)=>({id,title:id,messages:[],updatedAt:1,cloudVersion});
test("only previously cloud-backed conversations missing from confirmed complete history are removed",()=>{
 const old=chat("old","2026-12-14T00:00:00Z"),legacy=chat("legacy",null),newDraft=chat("draft",undefined),present=chat("present","v");
 const all=[old,legacy,newDraft,present],remote=new Set(["present"]);
 assert.deepEqual(confirmedMissingChats(all,remote,false),[]);
 const missing=new Set(confirmedMissingChats(all,remote,true));
 assert.deepEqual([...missing],["old","legacy"]);
 assert.deepEqual(removeConfirmedChats(all,missing),[newDraft,present]);
 assert.equal(removeConfirmedChats(all,new Set(["draft"])),all);
});
test("complete empty index proves deletion, capped or malformed indexes do not",()=>{
 const r={id:"a",user_id:"owner",updated_at:"2026-12-14T00:00:00Z"};
 assert.deepEqual([...validCompleteChatIndex([],"owner",1000)],[]);
 assert.deepEqual([...validCompleteChatIndex([r],"owner",1000)],["a"]);
 for(const bad of [[r,r],[{...r,user_id:"other"}],[{...r,updated_at:"bad"}],[null]])assert.equal(validCompleteChatIndex(bad,"owner",1000),null);
 assert.equal(validCompleteChatIndex([r],"owner",1),null);
});
