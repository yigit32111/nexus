import {readFileSync} from "node:fs";

export const repository = "yigit32111/nexus";
export const {rules:expectedRules} = JSON.parse(
  readFileSync(new URL("../.github/rulesets/main.json", import.meta.url), "utf8")
);
const required = expectedRules.find(rule => rule.type === "required_status_checks")
  ?.parameters?.required_status_checks;

// The provider's native ruleset protects the branch. This separate check protects
// a deployment even if the ruleset has not yet been installed or has drifted.
export function requireChecks(sha, result) {
  const rows = result?.check_runs;
  if (!Array.isArray(rows) || result.total_count !== rows.length)
    throw Error("Incomplete GitHub check list");
  if (!Array.isArray(required) || required.length < 10 ||
      new Set(required.map(check => check.context)).size !== required.length)
    throw Error("Invalid release check policy");
  const blocked = required.filter(({context, integration_id}) => {
    const matches = rows.filter(row => row?.name === context && row.app?.id === integration_id);
    return matches.length !== 1 || matches[0].head_sha !== sha ||
      matches[0].status !== "completed" || matches[0].conclusion !== "success";
  });
  if (blocked.length) throw Error("Unconfirmed required checks: " + blocked.map(c => c.context).join(", "));
}

export function mergedHead(sha, pulls) {
  const matches = Array.isArray(pulls) ? pulls.filter(pr =>
    pr?.state === "closed" && pr.merged_at && pr.merge_commit_sha === sha &&
    pr.base?.repo?.full_name === repository && pr.base.ref === "main" &&
    /^[a-f0-9]{40}$/.test(pr.head?.sha)
  ) : [];
  if (matches.length !== 1) throw Error("Release requires a merged PR targeting main for this exact commit");
  return matches[0].head.sha;
}

export async function verifyMerge(sha, api) {
  const head = mergedHead(sha, await api("commits/" + sha + "/pulls?per_page=100"));
  // Check both snapshots. A passing PR cannot vouch for a changed merge tree.
  await Promise.all([...new Set([head, sha])].map(async ref => {
    const result = await api("commits/" + ref + "/check-runs?filter=latest&per_page=100");
    requireChecks(ref, result);
  }));
}
