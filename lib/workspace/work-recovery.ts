import {parseJobStart, validJobId, type ServerTask} from "./server-task-state.ts";

export function workVersion(job: ServerTask) {
  return [job.id, job.status, job.task.updatedAt, job.task.steps.findIndex(s => s.reply === undefined)].join(":");
}

export function needsRetryConsent(job: ServerTask) {
  return job.status === "failed" || job.status === "interrupted" || job.status === "cancelled";
}

export function resumeRequest(job: ServerTask, id: string, mode: ServerTask["mode"], confirmRetry: boolean) {
  return {action:"resume", id, previous:job.id, version:workVersion(job), mode, confirmRetry};
}

// A continuation only supplies a reference. No client-supplied output or
// instruction can replace the server checkpoint during a resume.
export function planWorkRequest(body: Record<string,unknown>, current: ServerTask|null) {
  if (body.action !== undefined && body.action !== "resume") return {kind:"invalid"} as const;
  if (!validJobId(body.id)) return {kind:"invalid"} as const;
  if (body.id === current?.id) return {kind:"existing", job:current} as const;
  if (body.action === "resume") {
    if ("task" in body || !validJobId(body.previous)) return {kind:"invalid"} as const;
    if (!current || current.id !== body.previous || body.version !== workVersion(current) ||
        current.status === "running" || current.status === "completed" ||
        (needsRetryConsent(current) && body.confirmRetry !== true)) return {kind:"conflict"} as const;
  }
  const start = parseJobStart(body.action === "resume" && current
    ? {...body, task:{...current.task, id:body.id}} : body);
  if (!start) return {kind:"invalid"} as const;
  if (current?.status === "running" || (current?.id ?? null) !== start.previous) return {kind:"conflict"} as const;
  return {kind:"start", start} as const;
}

export function workSnapshot(job: ServerTask|null, version: string|null) {
  if (job?.status === "running" && version === workVersion(job)) return {unchanged:true} as const;
  return {job};
}

// Back off only while there is no new information. A changed stage resets
// the delay and an online/visibility event can request an immediate read.
export function workPollDelay(unchanged: number, failures: number) {
  if (failures > 0) return Math.min(30000, 2000 * 2 ** Math.min(4, failures - 1));
  return unchanged < 2 ? 2500 : unchanged < 5 ? 5000 : 8000;
}
