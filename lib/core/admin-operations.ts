import { isProvider, type Provider } from "../ai/types.ts";

export const actions = {
  connect: "Bağlantı ekleme",
  "POST connections rotate": "Anahtar değiştirme",
  "DELETE connections": "Bağlantı kaldırma",
  "PUT admin": "BYOK ayar değişikliği",
};
type EventCount = { ok: number; failed: number };
type Report = {
  events: Partial<Record<keyof typeof actions, EventCount>>;
  enabled: boolean;
  accepting: boolean;
  disabled: Provider[];
  knowledge: { pending: number; quarantined: number; ready: number };
  cache: boolean;
  overdue: number;
};

const count = (n: unknown) => Number.isSafeInteger(n) && Number(n) >= 0;

// Only render a complete RPC response. A missing migration or a malformed
// counter must not masquerade as zero traffic or a healthy system.
export function parseOperations(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const r = value as Report;
  const k = r.knowledge;
  if (!k || ![k.pending, k.quarantined, k.ready, r.overdue].every(count)
    || ![r.cache, r.enabled, r.accepting].every(b => typeof b === "boolean")
    || !Array.isArray(r.disabled) || !r.disabled.every(isProvider)
    || !r.events || typeof r.events !== "object" || Array.isArray(r.events)) return null;
  const events = [];
  for (const [key, label] of Object.entries(actions)) {
    const name = key as keyof typeof actions;
    const row = Object.hasOwn(r.events, name) ? r.events[name] : { ok: 0, failed: 0 };
    if (!row || !count(row.ok) || !count(row.failed)) return null;
    events.push({ label, ok: row.ok, failed: row.failed });
  }
  return {
    events, overdue: r.overdue, cache: r.cache,
    knowledge: { pending: k.pending, quarantined: k.quarantined, ready: k.ready },
    flags: { enabled: r.enabled, accepting: r.accepting, disabled: r.disabled },
  };
}

export function cacheAccess(stage: string | undefined, enabled: boolean, ready: number) {
  if (!enabled) return "Kapalı";
  const mode = stage === "internal" ? "Yalnızca sahip" : stage === "shadow" ? "Gölge"
    : ["5", "25", "50", "100"].includes(stage ?? "") ? "Uygun trafiğin %" + stage : null;
  if (!mode) return "Kapalı";
  return ready ? mode : "Onay bekliyor";
}
