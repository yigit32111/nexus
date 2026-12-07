import {readFile,writeFile,mkdir} from "node:fs/promises";
import {createHash} from "node:crypto";
const raw=(await readFile(new URL("../tests/fixtures/video-storage-fixture.b64",import.meta.url),"utf8")).trim();
const bytes=Buffer.from(raw,"base64");
if(bytes.length!==1598||bytes.toString("base64")!==raw||bytes.subarray(4,8).toString()!=="ftyp"||createHash("sha256").update(bytes).digest("hex")!=="724e6e7017434cda260ba5cc9ffc41e15ddd0f6b6cfd040c102a93da3d93895f")throw Error("Synthetic MP4 fixture integrity failed");
await mkdir("test-results",{recursive:true});
await writeFile("test-results/video-storage-fixture.mp4",bytes);
console.log("Verified pinned 1598-byte synthetic H.264 MP4");
