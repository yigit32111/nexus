import test from "node:test";
import assert from "node:assert/strict";
import {textSpans,FIND_LIMIT} from "../lib/chat/conversation-find.ts";
import {searchText} from "../lib/chat/history-search.ts";

function hits(text,query,limit=FIND_LIMIT){
 return textSpans(text,searchText(query).folded,limit).map(({start,end})=>text.slice(start,end));
}
test("conversation find keeps raw positions through Turkish case, spaces and combining marks",()=>{
 assert.deepEqual(hits("   İyi   FİKİR\nI\u0307yi fikir  ", "iyi fikir"),["İyi   FİKİR","I\u0307yi fikir"]);
 assert.deepEqual(hits("😀  A\u0308BC   son A\u0308BC", "äbc"),["A\u0308BC","A\u0308BC"]);
 assert.deepEqual(hits("  IĞDIR   i\u0307zmir İstanbul", "izmir"),["i\u0307zmir"]);
 assert.deepEqual(hits(" a\nb\tc   d ","b c d"),["b\tc   d"]);
});
test("conversation find matches literal, non-overlapping occurrences without splitting emoji",()=>{
 assert.deepEqual(hits("abc.*?😀 a.*?😀", ".*?😀"),[".*?😀",".*?😀"]);
 assert.deepEqual(hits("  A\u0308👨‍👦","👦"),["👦"]);
 assert.deepEqual(hits("  aaaa   aa","aa"),["aa","aa","aa"]);
 assert.deepEqual(hits("aaaaa","aa"),["aa","aa"]);
 assert.deepEqual(hits("a","  "),[]);
 assert.deepEqual(hits("a".repeat(10000),"a",2),["a","a"]);
 assert.deepEqual(hits("a".repeat(10000),"a",0),[]);
});
