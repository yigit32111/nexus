import type { SupabaseClient } from "@supabase/supabase-js";

export const CHAT_CLOUD_FIELDS = "id,user_id,title,messages,updated_at,pinned,archived,project_id";
const PAGE_SIZE = 100;

export type CloudChat = {
  id: string;
  user_id: string;
  title: string | null;
  messages: unknown;
  updated_at: string | null;
  pinned: boolean;
  archived: boolean;
  project_id: string | null;
};

export async function readCloudChatHistory(client: SupabaseClient, userId: string, signal: AbortSignal) {
  const rows = new Map<string, CloudChat>();
  let cursor: string | undefined;

  while (!signal.aborted) {
    let query = client.from("nexus_chats").select(CHAT_CLOUD_FIELDS).eq("user_id", userId)
      .order("id", { ascending: true }).limit(PAGE_SIZE).abortSignal(signal);
    if (cursor !== undefined) query = query.gt("id", cursor);
    const { data, error } = await query;
    if (error || !data || signal.aborted) break;

    for (const row of data) {
      if (row.user_id === userId) rows.set(row.id, row);
    }

    if (data.length < PAGE_SIZE) return { data: [...rows.values()], complete: true };
    const next: string = data[data.length - 1].id;
    if (next === cursor) break;
    cursor = next;
  }

  return { data: [...rows.values()], complete: false };
}
