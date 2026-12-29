import { chooseModel, type CatalogModel } from "./model-policy.ts";
import { combinedHealthPenalty } from "./health-weight.ts";
import type { RoutingWindow, Decision } from "./routing-window.ts";

type Request = {
  requested: string;
  defaultId: string;
  query: string;
  images: number;
  inputTokens: number;
  maxCompletionTokens: number;
  purpose?: "answer" | "planner";
  stream?: boolean;
};
export function selectRoute(
  models: CatalogModel[],
  args: Request,
  score: (id: string) => number,
  health: RoutingWindow,
  mode: "active" | "shadow" | "disabled",
  now = Date.now(),
): { model: CatalogModel | undefined; decision?: Decision } {
  const route = (scorer: (id: string) => number, capacity?: number) =>
    chooseModel(
      models,
      args.requested,
      args.defaultId,
      args.query,
      args.images,
      args.inputTokens,
      scorer,
      args.purpose,
      capacity,
    );
  if (
    mode === "disabled" ||
    args.requested !== "auto" ||
    args.purpose === "planner" ||
    args.stream === undefined
  )
    return { model: route(score) };
  // Freeze both observations for a like-for-like comparison on the same verified catalog.
  const values = new Map<string, number>();
  const base = (id: string) => {
    if (!values.has(id)) values.set(id, score(id));
    return values.get(id)!;
  };
  const current = route(base);
  if (!current) return { model: current };
  const candidate = route(
    (id) =>
      combinedHealthPenalty(base(id), health.penalty(id, !!args.stream, now)),
    args.maxCompletionTokens,
  );
  const decision = {
    mode,
    changed: !!candidate && candidate.id !== current.id,
  };
  return {
    model: mode === "active" ? (candidate ?? current) : current,
    decision,
  };
}
