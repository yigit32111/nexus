import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
test("candidate discovery is server-only, bounded, cancellable and uses the private RPC",()=>{
 const s=readFileSync(new URL("../lib/providers/video-poll-rpc.ts",import.meta.url),"utf8");
 assert.match(s,/import "server-only"/);
 assert.match(s,/limit<1\|\|limit>2\|\|parent\.aborted/);
 assert.match(s,/rpc\("nexus_video_poll_candidates",\{p_limit:limit\}\)\.abortSignal\(AbortSignal\.any\(\[parent,AbortSignal\.timeout\(4000\)\]\)\)/);
 assert.match(s,/if\(error\|\|parent\.aborted\)throw Error\("VIDEO_POLL_DB"\)/);
});
