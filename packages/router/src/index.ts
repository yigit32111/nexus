import {chooseModel,type CatalogModel} from "../../../lib/core/model-policy.ts";
export {isFreeModel,matchesRoutingInput,modelOutputLimit,type CatalogModel} from "../../../lib/core/model-policy.ts";
export {parseFreeCatalog,discoverFreeCatalog,type FreeCatalogModel} from "../../../lib/core/free-catalog.ts";

export type FreeRoutingOptions = {
  defaultId?: string;
  images?: number;
  inputTokens: number;
  healthScore?: (id: string) => number;
  purpose?: "answer" | "planner";
};
/** Select an eligible zero-priced catalog entry without contacting a provider. */
export function chooseFreeModel(models: readonly CatalogModel[],query:string,options:FreeRoutingOptions):CatalogModel|undefined {
  return chooseModel([...models],"auto",options.defaultId??"",query,options.images??0,options.inputTokens,options.healthScore,options.purpose);
}
export {planFreeRoute,type RoutePlanOptions,type RouteCandidate,type RejectionReason,type FreeRoutePlan} from "./route-plan.ts";
