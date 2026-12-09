import type { SupabaseClient } from "@supabase/supabase-js";
import {remoteChatTime,validChatTime} from "./chat-timestamps.ts";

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

type CloudChatWrite = Omit<CloudChat, "updated_at"> & { updated_at: string };

export async function writeCloudChat(client: SupabaseClient, row: CloudChatWrite, expected: string | null | undefined) {
  const previous = expected ? Date.parse(expected) : NaN;
  const updatedAt = Number.isFinite(previous) && previous >= Date.parse(row.updated_at)
    ? new Date(previous + 1).toISOString()
    : row.updated_at;
  const values = { ...row, updated_at: updatedAt };
  const table = client.from("nexus_chats");
  const update = expected === undefined ? null : table.update(values).eq("id", row.id).eq("user_id", row.user_id);
  const write = update
    ? expected === null ? update.is("updated_at", null) : update.eq("updated_at", expected)
    : table.upsert(values, { onConflict: "id", ignoreDuplicates: true });
  const { data, error } = await write.select("id,updated_at").maybeSingle();
  if (error) return { status: "error" } as const;
  if (!data) return { status: "conflict" } as const;
  if (data.id !== row.id || typeof data.updated_at !== "string") return { status: "error" } as const;
  return { status: "saved", version: data.updated_at as string } as const;
}

export async function readCloudChatHistory(client: SupabaseClient, userId: string, signal: AbortSignal) {
  const rows = new Map<string, CloudChat>();
  let cursor: string | undefined;

  while (!signal.aborted) {
    try {
      let query = client.from("nexus_chats").select(CHAT_CLOUD_FIELDS).eq("user_id", userId)
        .order("id", { ascending: true }).limit(PAGE_SIZE).abortSignal(signal);
      if (cursor !== undefined) query = query.gt("id", cursor);
      const { data, error } = await query;
      if (error || !Array.isArray(data) || signal.aborted || data.length > PAGE_SIZE) break;

      // A malformed or non-progressing page is not proof of a complete history.
      // Validate the entire page before replacing any cached records.
      let last = cursor;
      let valid = true;
      for (const row of data) {
        if (!row || row.user_id !== userId || typeof row.id !== "string" || !row.id ||
            (last !== undefined && row.id <= last) || !validChatTime(remoteChatTime(row.updated_at))) {
          valid = false;
          break;
        }
        last = row.id;
      }
      if (!valid) break;
      for (const row of data) rows.set(row.id, row);

      if (data.length < PAGE_SIZE) return { data: [...rows.values()], complete: true };
      cursor = last;
    } catch {
      // Retain confirmed pages on a rejected request, not just PostgREST errors.
      break;
    }
  }

  return { data: [...rows.values()], complete: false };
}
