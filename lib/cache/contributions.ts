import "server-only";
import { createHmac } from "node:crypto";
import { createAdminClient } from "../../utils/supabase/admin";
import type { ChatInput } from "../chat/server/validation";
import { digest } from "./layers";
import { publicAnswer, publicQuestion, publishable } from "./contribution-policy";
import { quickResponse } from "./engine";

export function contributionReceipt(token: string, account: string, id: string, version: number) {
  return createHmac("sha256", token).update([account, id, version].join("/")).digest("hex");
}

// Run only after entitlement and routing. Never send a raw question to the
// lookup and never cache an approval locally after it can be withdrawn.
export async function prepareContribution(
  input: ChatInput,
  model: string,
  stream: boolean,
  personal: boolean,
) {
  const { req, user, contribution: q, requestStarted } = input;
  if (!q || model === "auto" || (input.model !== "auto" && input.model !== model) || req.signal.aborted)
    return;
  const db = createAdminClient((url, options) =>
    fetch(url, {
      ...options,
      cache: "no-store",
      signal: AbortSignal.any([req.signal, AbortSignal.timeout(750)]),
    }),
  );
  const key = digest(q.key);
  const [hit, consent] = await Promise.all([
    db.rpc("nexus_contribution_match", { p_model: model, p_key: key }),
    q.standalone && !personal
      ? db
          .from("nexus_contribution_grants")
          .select("id")
          .eq("account_id", user.id)
          .eq("enabled", true)
          .eq("notice_version", 1)
          .lte("decided_at", new Date(requestStarted).toISOString())
          .maybeSingle()
      : null,
  ]);
  if (req.signal.aborted || hit.error) return;
  const row = hit.data?.[0];
  if (row) {
    if (
      row.model_id !== model ||
      publicQuestion(row.question)?.key !== q.key ||
      !publishable(q, row.answer)
    )
      return;
    const signature = contributionReceipt(row.vote_token, user.id, row.id, row.version);
    return quickResponse(
      ["verified", row.id, row.version, Date.parse(row.approved_at), signature, 0, "community"].join("/"),
      row.answer,
      stream,
      { origin: "community", verifiedAt: row.approved_at },
    );
  }
  if (!consent?.data?.id || consent.error) return;
  const grant = consent.data.id;
  return async (actualModel: string, answer: string) => {
    if (req.signal.aborted || !publicAnswer(answer) || (input.model !== "auto" && actualModel !== model))
      return;
    try {
      // The RPC locks the same grant and checks it again after generation.
      await db.rpc("nexus_contribution_submit", {
        p_grant: grant,
        p_user: user.id,
        p_model: actualModel,
        p_key: key,
        p_question: q.question,
        p_answer: answer.trim(),
        p_category: q.category,
      });
    } catch {
      /* Optional persistence must never break a settled chat. */
    }
  };
}
