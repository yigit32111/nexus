import test from "node:test";
import assert from "node:assert/strict";
import {deletionTargets,workspaceAreaPath} from "../lib/chat/conversation-area.ts";
test("history deletion is scoped, including legacy project chats, archives and pending deletions",()=>{
 const chats=[{id:"a",messages:[]},{id:"b",projectId:"p",messages:[]},{id:"c",messages:[{workspaceArea:"work"}],archived:true},{id:"d",area:"chat",projectId:"p",messages:[]},{id:"e",messages:[]}];
 const ids=scope=>deletionTargets(chats,scope,new Set(["e"])).map(c=>c.id);
 assert.deepEqual(ids("chat"),["a","d"]);
 assert.deepEqual(ids("work"),["b","c"]);
 assert.deepEqual(ids("all"),["a","b","c","d"]);
 assert.deepEqual(ids(undefined),[]);
 assert.deepEqual(ids("typo"),[]);
});
test("leaving Work removes duplicate mode flags without losing a shared link",()=>{
 assert.equal(workspaceAreaPath("https://example.org/share?mode=work&x=1&mode=work#doc","chat"),"/share?x=1#doc");
});
test("Free redirect exits the legacy Work route while preserving the task link",()=>{
 assert.equal(workspaceAreaPath("https://example.org/workspace?x=1&mode=work#workflow","chat"),"/?x=1#workflow");
});
