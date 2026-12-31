import { createHash } from "node:crypto";
import {
  renderCacheCommand,
  renderCacheHost,
} from "../core/render-cache-redis.ts";
import {
  identity,
  normalizeQuestion,
  validateCandidate,
  vectorVersion,
  type Entry,
  type Fact,
} from "./catalog.ts";

export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
export class MemoryCache {
  private rows = new Map<string, { row: Entry; end: number; size: number }>();
  bytes = 0;
  max: number;
  constructor(max: number) {
    this.max = max;
  }
  delete(key: string) {
    const prev = this.rows.get(key);
    if (prev) {
      this.bytes -= prev.size;
      this.rows.delete(key);
    }
  }
  get(key: string, now = Date.now()) {
    const item = this.rows.get(key);
    if (!item) return;
    if (item.end <= now) {
      this.delete(key);
      return;
    }
    this.rows.delete(key);
    this.rows.set(key, item);
    return item.row;
  }
  set(key: string, row: Entry, now = Date.now()) {
    this.delete(key);
    const size = 2 * JSON.stringify(row).length + 512;
    if (size > this.max) return;
    while (
      this.rows.size &&
      (this.bytes + size > this.max || this.rows.size >= 4096)
    )
      this.delete(this.rows.keys().next().value!);
    this.rows.set(key, {
      row,
      end: Math.min(
        Date.parse(row.expires_at),
        now + 50000 + Math.random() * 10000,
      ),
      size,
    });
    this.bytes += size;
  }
}
const memory = new MemoryCache(
  Math.min(
    64,
    Math.max(1, Number(process.env.NEXUS_CACHE_MAX_MEMORY_MB) || 64),
  ) * 1048576,
);
const flights = new Map<string, Promise<Entry | undefined>>();
export function singleFlight(
  key: string,
  load: () => Promise<Entry | undefined>,
) {
  const active = flights.get(key);
  if (active) return active;
  if (flights.size >= 256) return Promise.resolve(undefined);
  const task = load().finally(() => flights.delete(key));
  flights.set(key, task);
  return task;
}
let retry = 0;
export async function redis(args: string[]) {
  const host = renderCacheHost(process.env);
  if (!host || Date.now() < retry) return;
  const result = await renderCacheCommand(
    host,
    args,
    AbortSignal.timeout(45),
  ).catch(() => undefined);
  if (result === undefined) retry = Date.now() + 10000;
  return result;
}
export type Hit = { row: Entry; layer: "L0" | "L1" | "L2" | "L3" };
export const enabled = (flag: string) =>
  process.env["NEXUS_" + flag + "_ENABLED"] === "true";
export async function lookupExactMatch(
  f: Fact,
  raw: string,
  epoch: string,
  id: string,
  version: number,
  pinned: boolean,
  load: () => Promise<Entry | undefined>,
  command = redis,
): Promise<Hit | undefined> {
  const normalized = normalizeQuestion(raw, f.lang);
  const key =
    "nexus:public:v1:" +
    digest(
      [
        epoch,
        id,
        version,
        vectorVersion,
        identity(f),
        normalized,
      ].join("|"),
    );
  const valid = (r?: Entry): r is Entry =>
    !!r &&
    r.id === id &&
    r.version === version &&
    validateCandidate(f, r) &&
    [r.question, ...r.aliases].some(
      (a) => normalizeQuestion(a, f.lang) === normalized,
    );
  if (pinned) {
    const row = await singleFlight(key, load);
    return valid(row) ? { row, layer: "L0" } : undefined;
  }
  const local = enabled("MEMORY_CACHE"),
    distributed = enabled("REDIS_RESPONSE_CACHE");
  const cached = local ? memory.get(key) : undefined;
  if (valid(cached)) return { row: cached, layer: "L1" };
  const read = async () => {
    try {
      const data = await command(["GET", key]);
      if (typeof data === "string") {
        const r: Entry = JSON.parse(data);
        if (valid(r)) return r;
      }
    } catch {}
  };
  if (distributed) {
    const row = await read();
    if (row) {
      if (local) memory.set(key, row);
      return { row, layer: "L2" };
    }
  }
  const row = await singleFlight(key, async () => {
    if (distributed) {
      const lock = await command([
        "SET",
        "nexus:public:v1:" + digest("lock" + key),
        "lock",
        "PX",
        "500",
        "NX",
      ]).catch(() => undefined);
      if (lock === null) {
        await new Promise((r) => setTimeout(r, 35));
        const found = await read();
        if (found) return found;
      }
    }
    const entry = await load();
    if (valid(entry) && distributed)
      await command(["SET", key, JSON.stringify(entry), "PX", "120000"]).catch(() => undefined);
    return entry;
  });
  if (!valid(row)) return;
  if (local) memory.set(key, row);
  return { row, layer: "L0" };
}
export function lookupSemanticMatch(
  f: Fact,
  candidates: { candidate: Entry; score: number }[],
  threshold: number,
): Hit | undefined {
  const best = candidates
    .filter(
      (c) =>
        c?.candidate?.model === vectorVersion &&
        Number.isFinite(c.score) &&
        c.score >= Math.max(0.98, threshold) &&
        validateCandidate(f, c.candidate),
    )
    .sort((a, b) => b.score - a.score)[0];
  if (best) return { row: best.candidate, layer: "L3" };
}
