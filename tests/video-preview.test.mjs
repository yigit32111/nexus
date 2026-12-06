import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseVideoPreview,previewMimeType,previewExtension,VIDEO_ASPECTS,VIDEO_DURATIONS,VIDEO_STYLES} from "../lib/providers/video-preview.ts";
test("local video preview accepts only bounded explicit settings",()=>{
 for(const aspect of Object.keys(VIDEO_ASPECTS))for(const duration of VIDEO_DURATIONS)for(const style of VIDEO_STYLES)assert.deepEqual(parseVideoPreview({title:" NEXUS ",aspect,duration,style}),{title:"NEXUS",aspect,duration,style});
 const ok={title:"NEXUS",aspect:"16:9",duration:5,style:"orbit"};
 for(const invalid of [null,[],{...ok,title:" "},{...ok,title:"x".repeat(81)},{...ok,aspect:"__proto__"},{...ok,aspect:"8K"},{...ok,duration:600},{...ok,style:"unknown"}])assert.equal(parseVideoPreview(invalid),null);
});
test("local recording chooses supported browser formats only",()=>{
 assert.equal(previewMimeType(m=>m==="video/mp4"),"video/mp4");
 assert.equal(previewMimeType(()=>false),undefined);
 assert.equal(previewExtension("video/webm;codecs=vp8"),"webm");
 assert.equal(previewExtension("video/mp4"),"mp4");
 assert.equal(previewExtension("text/html"),null);
});
test("video studio is authenticated admin preview with no outbound generation",()=>{
 const studio=readFileSync(new URL("../components/VideoStudio.tsx",import.meta.url),"utf8");
 const page=readFileSync(new URL("../app/studio/videos/page.tsx",import.meta.url),"utf8");
 assert.match(page,/getCoreAdmin\(\)/);
 assert.match(page,/if\(!user\)notFound\(\)/);
 assert.doesNotMatch(studio,/\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon)\s*\(/);
 assert.match(studio,/captureStream\(24\)/);
 assert.match(studio,/URL\.revokeObjectURL/);
 assert.match(studio,/yapay zekâ değildir/);
});
