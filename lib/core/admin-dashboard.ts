export const sections = {
  overview: "Genel bakış",
  cost: "Kullanım ve maliyet",
  limits: "Kotalar ve üyelik",
  operations: "Sistem durumu",
  providers: "Kişisel API’ler",
  knowledge: "Hızlı yanıtlar",
  settings: "Teknik kontroller",
} as const;
export type AdminView = keyof typeof sections;

export function adminView(value: unknown, owner: boolean): AdminView | null {
  if (value === undefined || value === "overview") return "overview";
  if (value === "cost" || value === "limits") return value;
  if (!owner) return null;
  if (value === "performance") return "operations";
  if (value === "operations" || value === "providers" || value === "knowledge" || value === "settings") return value;
  return null;
}

function integer(value: unknown) {
  if (typeof value === "string" && /^\d{1,24}$/.test(value)) return BigInt(value);
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? BigInt(value) : null;
}

export function accountSummary(data: Record<string, unknown> | null) {
  if (!data) return null;
  const paid = integer(data.pro), other = integer(data.free);
  const online = integer(data.online), tokens = integer(data.tokens);
  if (paid === null || other === null || online === null || tokens === null) return null;
  return {total: paid + other, paid, other, online, tokens};
}

type DailyRow = {requests: unknown; images: unknown; reserved_microusd: unknown};
type Limits = {global_requests: unknown; global_budget_microusd: unknown; user_requests: unknown; user_budget_microusd: unknown};

export function dailySummary(limits: Limits | null, rows: DailyRow[] | null, count: number | null) {
  if (!limits || !rows) return null;
  const cap = integer(limits.global_requests), budget = integer(limits.global_budget_microusd);
  const perUser = integer(limits.user_requests), perBudget = integer(limits.user_budget_microusd);
  if (cap === null || budget === null || perUser === null || perBudget === null) return null;
  let requests = BigInt(0), reserved = BigInt(0), images = BigInt(0);
  for (const row of rows) {
    const r = integer(row.requests), cost = integer(row.reserved_microusd), i = integer(row.images);
    if (r === null || cost === null || i === null) return null;
    requests += r;
    reserved += cost;
    images += i;
  }
  const partial = count !== rows.length;
  const remaining = partial ? null : requests >= cap ? BigInt(0) : cap - requests;
  return {requests, reserved, images, cap, budget, perUser, perBudget, partial, remaining};
}
