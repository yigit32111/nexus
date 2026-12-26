import { chooseModel, isFreeModel, matchesRoutingInput, modelOutputLimit, type CatalogModel } from "../../../lib/core/model-policy.ts";

export type RoutePlanOptions = Readonly<{
  inputTokens: number;
  images?: number;
  nativeVideo?: boolean;
  purpose?: "answer" | "planner";
  defaultId?: string;
  desiredOutputTokens?: number;
  minOutputTokens?: number;
  /** Maximum number of ordered candidate IDs, including the primary. */
  maxCandidates?: number;
  blockedIds?: readonly string[];
  requiredParameters?: readonly string[];
  healthScore?: (id: string) => number;
}>;

export type RouteCandidate = Readonly<{ id: string; maxOutputTokens: number }>;
export type RejectionReason = "invalid" | "duplicate" | "paid" | "blocked" | "capacity" | "parameters";
export type FreeRoutePlan = Readonly<{
  selected: RouteCandidate | null;
  fallbacks: readonly RouteCandidate[];
  eligibleModels: number;
  rejected: Readonly<Record<RejectionReason, number>>;
}>;

const positiveInt = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v > 0;
const nonnegativeInt = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const price = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
const stringList = (v: unknown): v is string[] => Array.isArray(v) && Array.from(v).every(x => typeof x === "string" && x.length > 0);

function modelId(raw: unknown): string | undefined {
  if (!raw || typeof raw !== "object" || !("id" in raw)) return undefined;
  const id = raw.id;
  return typeof id === "string" && id.length <= 180 && /^[a-z0-9._-]+\/[a-z0-9._-]+(?::[a-z0-9._-]+)?$/i.test(id) ? id : undefined;
}
function isCatalogEntry(raw: unknown): raw is CatalogModel {
  if (!modelId(raw)) return false;
  const row = raw as CatalogModel;
  return positiveInt(row.context) && typeof row.vision === "boolean" &&
    [row.prompt, row.completion, row.request, row.image].every(price) &&
    (row.cachedInputCeiling === undefined || price(row.cachedInputCeiling)) &&
    (row.nativeVideo === undefined || typeof row.nativeVideo === "boolean") &&
    (row.maxCompletionTokens === undefined || positiveInt(row.maxCompletionTokens)) &&
    (row.description === undefined || typeof row.description === "string") &&
    stringList(row.supported);
}

/**
 * Rank eligible zero-priced models from a supplied, trusted catalog, with
 * explicit output capacity and ordered fallbacks. Never contacts a provider,
 * performs inference, or substitutes a paid model. Prices must be rechecked
 * by the application at execution time.
 */
export function planFreeRoute(catalog: readonly CatalogModel[], query: string, options: RoutePlanOptions): FreeRoutePlan {
  if (!Array.isArray(catalog) || catalog.length > 10_000) throw new RangeError("catalog must contain at most 10000 entries");
  if (typeof query !== "string" || !query.trim() || query.length > 6000) throw new RangeError("invalid query");
  if (!options || typeof options !== "object" || Array.isArray(options)) throw new TypeError("options required");
  const { inputTokens, images = 0, nativeVideo = false, purpose = "answer", defaultId = "",
    desiredOutputTokens = 4096, minOutputTokens = 1, maxCandidates = 3,
    blockedIds = [], requiredParameters = [], healthScore } = options;
  if (!nonnegativeInt(inputTokens) || !nonnegativeInt(images) || typeof nativeVideo !== "boolean" ||
      !["answer", "planner"].includes(purpose) || typeof defaultId !== "string" ||
      !positiveInt(desiredOutputTokens) || !positiveInt(minOutputTokens) || minOutputTokens > desiredOutputTokens ||
      !positiveInt(maxCandidates) || maxCandidates > 10 ||
      !stringList(blockedIds) || !stringList(requiredParameters) ||
      (healthScore !== undefined && typeof healthScore !== "function")) {
    throw new TypeError("invalid route options");
  }
  const rejected: Record<RejectionReason, number> = { invalid: 0, duplicate: 0, paid: 0, blocked: 0, capacity: 0, parameters: 0 };
  const counts = new Map<string, number>();
  // Reject all duplicate IDs, even if one conflicting record looks free.
  for (const raw of catalog) {
    const id = modelId(raw);
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const blocked = new Set(blockedIds);
  const eligible: CatalogModel[] = [];
  const scores = new Map<string, number>();
  for (const row of catalog) {
    const id = modelId(row);
    if (!id) { rejected.invalid++; continue; }
    if (counts.get(id)! > 1) { rejected.duplicate++; continue; }
    if (!isCatalogEntry(row)) { rejected.invalid++; continue; }
    if (!isFreeModel(row)) { rejected.paid++; continue; }
    if (blocked.has(id)) { rejected.blocked++; continue; }
    if (!matchesRoutingInput(row, images, inputTokens, purpose, nativeVideo) ||
        modelOutputLimit(row, inputTokens, desiredOutputTokens) < minOutputTokens) {
      rejected.capacity++; continue;
    }
    if (!requiredParameters.every(parameter => row.supported.includes(parameter))) {
      rejected.parameters++; continue;
    }
    eligible.push(row);
    if (healthScore) {
      const score = healthScore(id);
      scores.set(id, Number.isFinite(score) ? score : 0);
    }
  }
  const candidates: RouteCandidate[] = [];
  let remaining = eligible;
  // Reuse the existing ranker, observing health only once per eligible ID.
  while (remaining.length && candidates.length < maxCandidates) {
    const selected = chooseModel(remaining, "auto", defaultId, query, images, inputTokens,
      id => scores.get(id) ?? 0, purpose);
    if (!selected) break;
    candidates.push({ id: selected.id, maxOutputTokens: modelOutputLimit(selected, inputTokens, desiredOutputTokens) });
    remaining = remaining.filter(model => model.id !== selected.id);
  }
  return { selected: candidates[0] ?? null, fallbacks: candidates.slice(1), eligibleModels: eligible.length, rejected };
}
