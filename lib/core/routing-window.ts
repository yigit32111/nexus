import type { CatalogModel } from "./model-policy.ts";
import { createHash } from "node:crypto";

export function routerMode(value: unknown = process.env.NEXUS_ROUTER_V2) {
  return value === "shadow" || value === "active" ? value : "disabled";
}
export type Decision = { mode: "shadow" | "active"; changed: boolean };
type Sample = {
  at: number;
  ok: boolean;
  latency: number;
  kind: "first" | "total" | "rejection";
  cost?: number;
  fallback: boolean;
  decision?: Decision;
  bytes: number;
};
const horizon = 15 * 60_000;
const percentile = (values: number[], p: number) =>
  values.length ? values[Math.ceil(values.length * p) - 1] : null;
function distribution(values: number[]) {
  values.sort((a, b) => a - b);
  return {
    count: values.length,
    p50: percentile(values, 0.5),
    p95: percentile(values, 0.95),
    max: values.at(-1) ?? null,
  };
}
function summarize(id: string, rows: Sample[]) {
  const times = (kind: Sample["kind"]) =>
    distribution(
      rows.filter((r) => r.ok && r.kind === kind).map((r) => r.latency),
    );
  const known = rows.filter((r) => r.cost !== undefined);
  const decisions = rows.filter((r) => r.decision);
  return {
    id,
    count: rows.length,
    failures: rows.filter((r) => !r.ok).length,
    first: times("first"),
    total: times("total"),
    fallbacks: rows.filter((r) => r.fallback).length,
    comparisons: decisions.length,
    changed: decisions.filter((r) => r.decision?.changed).length,
    known: known.length,
    microUsd: known.reduce((n, r) => n + BigInt(r.cost!), BigInt(0)).toString(),
    savedBytes: rows.reduce((n, r) => n + r.bytes, 0),
  };
}

// Bounded rolling aggregates. No prompt, provider body, account or chat identifiers.
export class RoutingWindow {
  private models = new Map<string, Sample[]>();
  private recent(id: string, now: number) {
    return (this.models.get(id) ?? []).filter(
      (s) => s.at <= now && now - s.at < horizon,
    );
  }
  observe(id: string, s: Sample) {
    if (
      !id ||
      id.length > 180 ||
      !/^[a-z0-9._:-]+\/[a-z0-9._:-]+$/i.test(id) ||
      id.startsWith("byok/") ||
      id.startsWith("verified/") ||
      !Number.isSafeInteger(s.at) ||
      s.at < 0 ||
      !Number.isFinite(s.latency) ||
      s.latency < 0
    )
      return;
    const previous = this.models.get(id)?.at(-1);
    if (previous && previous.at > s.at) return;
    const rows = this.recent(id, s.at).slice(-63);
    rows.push({
      at: s.at,
      latency: Math.min(s.latency, 600000),
      kind: s.kind,
      ok: s.ok,
      fallback: s.fallback,
      decision: s.decision
        ? { mode: s.decision.mode, changed: s.decision.changed }
        : undefined,
      cost: Number.isSafeInteger(s.cost) && s.cost! >= 0 ? s.cost : undefined,
      bytes: Number.isSafeInteger(s.bytes) && s.bytes >= 0 ? s.bytes : 0,
    });
    this.models.delete(id);
    if (this.models.size >= 200)
      this.models.delete(this.models.keys().next().value!);
    this.models.set(id, rows);
  }
  penalty(id: string, stream: boolean, now = Date.now()) {
    const rows = this.recent(id, now);
    if (rows.length < 5) return 0;
    const timings = rows
      .filter((r) => r.ok && r.kind === (stream ? "first" : "total"))
      .map((r) => r.latency);
    const tail = timings.length >= 5 ? distribution(timings).p95 : undefined;
    const delay = tail
      ? Math.min(2, Math.max(0, tail / (stream ? 2500 : 10000) - 1))
      : 0;
    const failure = rows.filter((r) => !r.ok).length / rows.length;
    return (
      -Math.min(5, delay + failure * 6) * (rows.length / (rows.length + 5))
    );
  }
  snapshot(now = Date.now()) {
    return [...this.models.keys()]
      .map((id) => summarize(id, this.recent(id, now)))
      .filter((m) => m.count)
      .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id));
  }
}

export function catalogRates(models: readonly CatalogModel[], at: number) {
  const rows = models
    .map((m) => ({
      model: m.id,
      input: m.prompt * 1e6,
      output: m.completion * 1e6,
      request: m.request,
      image: m.image,
      cacheCeiling: (m.cachedInputCeiling ?? m.prompt) * 1e6,
    }))
    .filter((r) =>
      [r.input, r.output, r.request, r.image, r.cacheCeiling].every(
        (n) => Number.isFinite(n) && n >= 0,
      ),
    )
    .sort((a, b) => a.model.localeCompare(b.model));
  return {
    asOf: at,
    expires: at + 120000,
    unit: "USD per million text tokens, USD per request/image",
    revision: createHash("sha256")
      .update(JSON.stringify(rows))
      .digest("hex")
      .slice(0, 16),
    rows,
  };
}
type State = {
  health: RoutingWindow;
  prices?: ReturnType<typeof catalogRates>;
};
const scope = globalThis as typeof globalThis & { nexusRoutingV2?: State };
export const routingState = (scope.nexusRoutingV2 ??= {
  health: new RoutingWindow(),
});
export function routingSnapshot(now = Date.now()) {
  const mode = routerMode();
  const prices = routingState.prices;
  return {
    mode,
    policy: "auto-2.0",
    windowSeconds: horizon / 1000,
    models: mode === "disabled" ? [] : routingState.health.snapshot(now),
    prices:
      mode !== "disabled" &&
      prices &&
      prices.asOf <= now &&
      prices.expires > now
        ? prices
        : null,
  };
}

export function recordAttempt(model: string, sample: Omit<Sample, "at">) {
  if (routerMode() === "disabled") return;
  routingState.health.observe(model, { ...sample, at: Date.now() });
}
