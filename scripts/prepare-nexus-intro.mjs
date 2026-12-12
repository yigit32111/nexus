import { mkdir, writeFile, rename, rm, stat } from "node:fs/promises";
import { resolve } from "node:path";

const destination = resolve("public/nexus-intro.mp4");
const temporary = destination + ".tmp";
const source = "https://d8j0ntlcm91z4.cloudfront.net/user_3NMs24M4VTTDLsq1FeDORgBJnUS/hf_20261212_093933_91aca093-96ea-45bb-8cbd-99b319268af9.mp4";
const maxBytes = 16 * 1024 * 1024;

async function prepareIntro() {
  try {
    if ((await stat(destination)).size > 0) return;
  } catch {}
  try {
    const response = await fetch(source, { signal: AbortSignal.timeout(12000), redirect: "error" });
    if (!response.ok || !response.body) throw Error("Intro download unavailable");
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxBytes) throw Error("Intro exceeds size limit");
        chunks.push(Buffer.from(value));
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
    const bytes = Buffer.concat(chunks);
    if (bytes.length < 12 || bytes.toString("ascii", 4, 8) !== "ftyp") throw Error("Invalid MP4");
    await mkdir(resolve("public"), { recursive: true });
    await writeFile(temporary, bytes);
    await rename(temporary, destination);
    console.log("NEXUS intro prepared");
  } catch {
    await rm(temporary, { force: true }).catch(() => {});
    console.warn("NEXUS intro unavailable; original splash remains enabled.");
  }
}
await prepareIntro();
