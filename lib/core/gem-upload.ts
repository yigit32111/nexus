import { readRawBody } from "./raw-request-body.ts";
import { readJsonLimited } from "./request-guard.ts";

export const MAX_GEM_BYTES = 8 * 1024 * 1024;
const allowed = new Set(["application/pdf", "text/plain"]);
const invalid = (status = 400) => ({
  ok: false as const, status,
  error: status === 413 ? "Dosya boyutu en fazla 8 MB olabilir." : "Dosya içeriği okunamadı."
});

function validate(gemId: string, fileName: string, fileType: string, buffer: Buffer) {
  gemId = gemId.trim();
  fileName = fileName.trim();
  if (!gemId || gemId.length > 100 || !fileName || /[\u0000-\u001f]/u.test(fileName + gemId)
      || !allowed.has(fileType) || !buffer.length) return invalid();
  if (buffer.length > MAX_GEM_BYTES) return invalid(413);
  if (fileType === "application/pdf" && buffer.subarray(0, 5).toString() !== "%PDF-") return invalid();
  if (fileType === "text/plain" && buffer.includes(0)) return invalid();
  return {ok: true as const, gemId, fileName:fileName.slice(0, 180), fileType, buffer};
}

/** Call after authentication. Raw bytes avoid expanding an 8 MiB file beyond
 * the proxy body buffer. Older clients can still submit the JSON envelope. */
export async function readGemUpload(req: Request, account: string) {
  const type = req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
  const scope = req.headers.get("x-nexus-knowledge-account");
  if (scope !== null && scope !== account) return invalid(409);
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return invalid(403);
  if (allowed.has(type)) {
    if (!scope) return invalid(409);
    const id = req.headers.get("x-nexus-gem") ?? "";
    let name: string;
    try { name = decodeURIComponent(req.headers.get("x-nexus-filename") ?? ""); }
    catch { return invalid(); }
    if (!id || !name) return invalid();
    const raw = await readRawBody(req, MAX_GEM_BYTES);
    if (!raw.ok) return invalid(raw.status);
    return validate(id, name, type, Buffer.from(raw.bytes.buffer,raw.bytes.byteOffset,raw.bytes.byteLength));
  }
  const parsed = await readJsonLimited(req, 12582912);
  if (!parsed.ok) {
    if (Number(req.headers.get("content-length")) > 10 * 1024 * 1024) return invalid(413);
    return {ok:false as const,status:parsed.status,error:parsed.error};
  }
  const b = parsed.value;
  if (!b || typeof b.gemId !== "string" || typeof b.fileName !== "string" || typeof b.dataUrl !== "string") return invalid();
  const m = b.dataUrl.match(/^data:([^;]+);base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!m || m[1] !== (b.fileType || "text/plain") || !allowed.has(m[1])) return invalid();
  return validate(b.gemId, b.fileName, m[1], Buffer.from(m[2], "base64"));
}
