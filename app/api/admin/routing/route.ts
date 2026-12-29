import { getCoreAdmin, isCoreOwnerId } from "../../../../lib/core/permissions";
import { accountJson } from "../../../../lib/core/account-http";
import { routingSnapshot } from "../../../../lib/core/routing-window";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  const user = await getCoreAdmin().catch(() => null);
  if (!user || !isCoreOwnerId(user.id)) return accountJson({}, 401);
  return accountJson(routingSnapshot());
}
