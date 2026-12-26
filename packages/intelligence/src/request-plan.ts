import { automaticIntelligence, type IntelligencePrefs } from "../../../lib/core/automatic-intelligence.ts";

export type RequestScope = Readonly<{
  attachments?: boolean;
  comparison?: boolean;
  live?: boolean;
  contextual?: boolean;
  specialContext?: boolean;
}>;

export type RequestPlanOptions = Readonly<{
  prefs?: IntelligencePrefs;
  scope?: RequestScope;
  /** Classify the data before using an external service; unknown is the default. */
  dataClassification?: "public" | "private" | "unknown";
  /** A caller-obtained, task-specific permission signal. This is not authorization. */
  externalLookupConsent?: boolean;
}>;

export type RequestPlanReason =
  | "external-consent-missing"
  | "data-not-public"
  | "context-restricted"
  | "web-disabled"
  | "potentially-sensitive-or-long"
  | "web-recommended"
  | "local-planning";

export type RequestPlan = Readonly<{
  route: "research" | "planner" | "standard";
  thinking: "fast" | "balanced" | "deep";
  externalLookupEligible: boolean;
  recommendWeb: boolean;
  multiStepResearch: boolean;
  exactCacheEligible: boolean;
  compressEvidence: boolean;
  reasons: readonly RequestPlanReason[];
}>;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * A conservative, offline request-planning facade. No external calls, query
 * echo, credentials, execution or cross-user cache. The application must still
 * check privacy, authorization, URL safety, consent and budget before dispatch.
 */
export function planRequest(query: string, options: RequestPlanOptions = {}): RequestPlan {
  if (typeof query !== "string" || !query.trim() || query.length > 6000) {
    throw new RangeError("query must be a nonempty string of at most 6000 characters");
  }
  if (!isRecord(options) || (options.prefs !== undefined && !isRecord(options.prefs)) ||
      (options.scope !== undefined && !isRecord(options.scope))) {
    throw new TypeError("options, prefs and scope must be objects");
  }
  const classification = options.dataClassification ?? "unknown";
  if (!["public", "private", "unknown"].includes(classification)) {
    throw new TypeError("invalid dataClassification");
  }
  const inputScope = options.scope ?? {};
  const inputFlags = [inputScope.attachments, inputScope.comparison, inputScope.live,
    inputScope.contextual, inputScope.specialContext];
  if (inputFlags.some(value => value !== undefined && typeof value !== "boolean") ||
      (options.externalLookupConsent !== undefined && typeof options.externalLookupConsent !== "boolean")) {
    throw new TypeError("scope and consent flags must be boolean");
  }
  const scope = {
    attachments: inputScope.attachments ?? false,
    comparison: inputScope.comparison ?? false,
    live: inputScope.live ?? false,
    contextual: inputScope.contextual ?? false,
    specialContext: inputScope.specialContext ?? false,
  };
  const prefs = options.prefs ?? {};
  const contextRestricted = Object.values(scope).some(Boolean);
  const explicitlyPublic = classification === "public";
  const consent = options.externalLookupConsent === true;
  const reasons: RequestPlanReason[] = [];
  // core plan integrates user preferences and a conservative heuristic; this
  // wrapper applies an additional default-deny boundary for external lookup.
  const core = automaticIntelligence(query, prefs, scope);
  // Explicit cache preference alone is not evidence of a stable request.
  const stableCache = prefs.responseCache === true &&
    automaticIntelligence(query, { ...prefs, responseCache: false }, scope).exactCache;
  if (!consent) reasons.push("external-consent-missing");
  if (!explicitlyPublic) reasons.push("data-not-public");
  if (contextRestricted) reasons.push("context-restricted");
  if (!core.webAllowed) reasons.push("web-disabled");
  if (!core.publicShort) reasons.push("potentially-sensitive-or-long");
  const externalLookupEligible =
    consent && explicitlyPublic && !contextRestricted && core.webAllowed && core.publicShort;
  const recommendWeb = externalLookupEligible && (core.forceWeb || core.expandResearch) && !core.avoidAutomaticWeb;
  reasons.push(recommendWeb ? "web-recommended" : "local-planning");
  return {
    route: recommendWeb ? "research" : core.plannerAllowed ? "planner" : "standard",
    thinking: core.thinking,
    externalLookupEligible,
    recommendWeb,
    multiStepResearch: recommendWeb && prefs.multiStepResearch !== false && core.multiStep,
    exactCacheEligible: explicitlyPublic && !contextRestricted && core.publicShort &&
      prefs.responseCache === true && stableCache && prefs.webSearch !== true && !core.forceWeb && !core.expandResearch,
    compressEvidence: prefs.compressWebContext !== false && core.compress,
    reasons,
  };
}
