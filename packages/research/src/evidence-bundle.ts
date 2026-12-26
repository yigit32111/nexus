import { fuseResearchRanks } from "../../../lib/core/research-fusion.ts";
import { rankEvidence, verifyClaims } from "../../../lib/core/research-quality.ts";
import { evidenceManifest } from "../../../lib/core/research-provenance.ts";
import { researchUrlKey, sanitizeWebSources, type WebSource } from "../../../lib/core/web-source.ts";

export type PrepareEvidenceOptions = Readonly<{
  maxSources?: number;
  /** Actual recorded acquisition time in ISO 8601 UTC, not export time. */
  retrievedAt?: string;
}>;

export type EvidenceBundle = Readonly<{
  /** Final citation order: use [web 1] for sources[0]. Do not reorder. */
  sources: readonly Readonly<WebSource>[];
  manifest: readonly Readonly<Awaited<ReturnType<typeof evidenceManifest>>[number]>[];
  stats: Readonly<{
    providerGroups: number;
    inputRows: number;
    invalidRows: number;
    duplicateRows: number;
    uniqueCandidates: number;
    rankedCandidates: number;
    selectedSources: number;
  }>;
}>;

const MAX_GROUPS = 8;
const MAX_ROWS_PER_GROUP = 40;
const MAX_RERANK = 60;

function acquisitionTime(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) {
    throw new TypeError("retrievedAt must be an ISO UTC timestamp");
  }
  const parsed = new Date(value);
  const canonical = value.length === 20 ? value.replace(/Z$/, ".000Z") : value;
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString() !== canonical) {
    throw new RangeError("retrievedAt is not a valid calendar timestamp");
  }
  return canonical;
}

/**
 * Normalize and deduplicate supplied search results, rerank a bounded RRF pool,
 * then assign citation numbers and fingerprint the selected passages.
 * Offline: does not fetch URLs, corroborate facts, or grant fetch authorization.
 */
export async function prepareEvidence(
  groups: readonly (readonly WebSource[])[],
  query: string,
  options: PrepareEvidenceOptions = {},
): Promise<EvidenceBundle> {
  if (typeof query !== "string" || !query.trim() || query.length > 6000) {
    throw new RangeError("query must be a nonempty string of at most 6000 characters");
  }
  if (!options || typeof options !== "object" || Array.isArray(options)) throw new TypeError("invalid options");
  if (!Array.isArray(groups) || groups.length > MAX_GROUPS ||
      Array.from(groups).some(group => !Array.isArray(group) || group.length > MAX_ROWS_PER_GROUP)) {
    throw new RangeError("provide at most 8 provider groups with at most 40 rows each");
  }
  const limit = options.maxSources ?? 6;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 6) {
    throw new RangeError("maxSources must be an integer from 1 to 6");
  }
  const retrievedAt = acquisitionTime(options.retrievedAt);
  const denseGroups: readonly (readonly WebSource[])[] = groups.map(group => Array.from(group));
  const inputRows = denseGroups.reduce((sum, group) => sum + group.length, 0);
  const invalidRows = denseGroups.reduce((sum, group) =>
    sum + group.reduce((count: number, row: WebSource) => count + Number(!sanitizeWebSources([row]).length), 0), 0);
  // Preserve provider positions when invalid rows are removed by rank fusion.
  const fused = fuseResearchRanks(denseGroups);
  const pool = fused.rows.slice(0, MAX_RERANK);
  const sources = rankEvidence(pool, query, fused.bonus).slice(0, limit);
  const manifest = await evidenceManifest(sources, query, retrievedAt);
  // Prevent accidental mutation or reordering after citations are issued.
  return Object.freeze({
    sources: Object.freeze(sources.map(row => Object.freeze({ ...row }))),
    manifest: Object.freeze(manifest.map(row => Object.freeze(row))),
    stats: Object.freeze({
      providerGroups: groups.length, inputRows, invalidRows,
      duplicateRows: fused.duplicates, uniqueCandidates: fused.rows.length,
      rankedCandidates: pool.length, selectedSources: sources.length,
    }),
  });
}

export type ClaimReviewStatus = ReturnType<typeof verifyClaims>[number]["status"];

/** Review recognized numbered statements only; not a fact checker. */
export function reviewEvidenceAnswer(answer: string, bundle: EvidenceBundle) {
  if (typeof answer !== "string" || answer.length > 100_000) {
    throw new RangeError("answer must be a string of at most 100000 characters");
  }
  if (!bundle || !Array.isArray(bundle.sources) || bundle.sources.length > 6 ||
      sanitizeWebSources(bundle.sources).length !== bundle.sources.length ||
      !Array.isArray(bundle.manifest) || bundle.manifest.length !== bundle.sources.length ||
      bundle.sources.some((source, i) => bundle.manifest[i]?.citation !== i + 1 ||
        bundle.manifest[i]?.canonicalUrl !== researchUrlKey(source.url))) {
    throw new TypeError("supply a prepared evidence bundle");
  }
  const claims = verifyClaims(answer, bundle.sources);
  const counts: Record<ClaimReviewStatus, number> = {
    SUPPORTED: 0, PARTIALLY_SUPPORTED: 0, CONTRADICTED: 0, INSUFFICIENT_EVIDENCE: 0,
  };
  for (const claim of claims) counts[claim.status]++;
  return {
    claims, counts,
    reviewLimitReached: claims.length === 64,
    needsReview: claims.length === 0 || claims.length === 64 || claims.some(claim => claim.status !== "SUPPORTED"),
  };
}
