import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseVideoArchive} from "../lib/providers/video-archive.ts";
const row={id:"10000000-0000-4000-8000-000000000001",bytes:12,createdAt:"2026-12-07T04:00:00Z",url:"https://untrusted.invalid"};
test("archive reconstructs same-origin asset URL and accepts empty list",()=>{
 assert.deepEqual(parseVideoArchive({videos:[]}),[]);
 assert.deepEqual(parseVideoArchive({videos:[row]}),[{...row,url:"/api/video/assets/"+row.id}]);
});
test("archive rejects malformed, duplicate or oversized rows",()=>{
 for(const videos of [[{...row,id:"../x"}],[{...row,bytes:0}],[{...row,bytes:50331649}],[{...row,createdAt:"invalid"}],[row,row],Array(11).fill(row)])assert.equal(parseVideoArchive({videos}),null);
});
test("archive uses explicit account-bound fetch and releases temporary previews",()=>{
 const src=readFileSync(new URL("../components/VideoArchive.tsx",import.meta.url),"utf8");
 assert.match(src,/X-Nexus-Video-Account/);assert.match(src,/URL.revokeObjectURL/);assert.match(src,/onAuthStateChange/);assert.match(src,/mediaRequest.current\?\.abort/);
 for(const path of ["../app/api/video/assets/route.ts","../app/api/video/assets/[id]/route.ts"]){
  const route=readFileSync(new URL(path,import.meta.url),"utf8");
  assert.match(route,/headers.get\("X-Nexus-Video-Account"\)!==user.id/);
 }
});
