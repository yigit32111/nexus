import test from "node:test";
import assert from "node:assert/strict";
import { selectVisibleChats } from "../lib/chat/workspace-projection.ts";
import { INTRO_MESSAGE } from "../types/nexus.ts";
import { titleForTurn } from "../lib/chat/chat-title.ts";

const message = (id, content, role = "assistant") => ({ id, content, role, createdAt: 1 });
const chat = (id, messages, extra = {}) => ({ id, title: id, messages, area: "chat", updatedAt: 1, ...extra });
const search = (chats, query, cache) => selectVisibleChats(chats, "chat", false, query, "", cache);

test("search folds Turkish and English I, canonical forms and repeated whitespace", () => {
  const entries = [chat("NEXUS AI", []), chat("IĞDIR", []), chat("I\u0307stanbul", [])];
  for (const [query, id] of [["  nexus \n ai ", "NEXUS AI"], ["ığdır", "IĞDIR"], ["ig\u0306dir", "IĞDIR"], ["istanbul", "I\u0307stanbul"]]) {
    assert.deepEqual(search(entries, query), [{ chat: entries.find(c => c.id === id) }]);
  }
  assert.deepEqual(search(entries, "\n   \t"), entries.map(chat => ({chat})));
});

test("search yields the latest matching message per chat and respects pinning and edits", () => {
  const first = message("a", "Önceki fikir");
  const latest = message("b", "Bir FİKİR\n daha", "user");
  const older = chat("notlar", [first, latest], { pinned: true });
  const newer = chat("tasarım", [message("c", "Fikir")], { updatedAt: 2 });
  const cache = new WeakMap();
  const rows = search([newer, older], "fikir", cache);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].chat, older);
  assert.deepEqual(rows[0].hit, { messageId: "b", before: "Bir ", match: "FİKİR", after: " daha" });
  assert.equal(rows[1].hit.messageId, "c");
  assert.equal(latest.content, "Bir FİKİR\n daha");
  const edited = { ...older, messages: [first, { ...latest, content: "Düzeltildi" }] };
  assert.equal(search([edited], "fikir", cache)[0].hit.messageId, "a");
  assert.equal(search([edited], "düzeltildi", cache)[0].hit.messageId, "b");
});

test("only search text in scope, avoiding messages for blank or title matches", () => {
  const scoped = chat("Okul", [message("a", "Hafta sonu")], {projectId:"p"});
  const others = [{area:"work"}, {projectId:"q"}, {archived:true}].map((extra, i) => ({
    ...scoped, ...extra, id: "skip" + i, get messages(){ throw Error("out of scope"); },
  }));
  const titleOnly = { ...scoped, get messages(){ throw Error("unnecessary scan"); } };
  for (const query of ["  ", "okul"]) assert.equal(search([titleOnly], query)[0].chat, titleOnly);
  assert.deepEqual(selectVisibleChats([...others, scoped], "chat", false, "sonu", "p").map(r => r.chat.id), ["Okul"]);
});

test("no matches from introductions, reasoning, sources, filenames or across message boundaries", () => {
  const c = chat("ders", [{ ...INTRO_MESSAGE, id: "forked" }, message("intro", "internal"),
    { ...message("a", "<think>internal</think>Konu<think>unfinished"), reasoning: "internal",
      webSources:[{title:"internal"}], ragSources:[{snippet:"internal"}], attachments:[{name:"internal"}] },
    message("b", "Başlığı", "user"),
  ]);
  for (const query of ["Merhaba", "internal", "unfinished", "konu başlığı"]) assert.deepEqual(search([c], query), []);
  assert.equal(search([c], "konu")[0].hit.messageId, "a");
});

test("excerpts stay bounded for long literal queries and never split emoji", () => {
  const query = "[x].*?" + "a".repeat(41) + "😀" + "a".repeat(200);
  const c = chat("ders", [message("m", "abc😀" + "b".repeat(11) + query + "end")]);
  const {before, match, after} = search([c], query)[0].hit;
  assert.ok((before + match + after).isWellFormed());
  assert.ok(before.startsWith("…😀"));
  assert.ok(match.endsWith("😀"));
  assert.equal(after, "…");
  assert.ok(match.length <= 49);
  assert.deepEqual(search([c], "[x].*?z"), []);
});

test("both default chat and Work titles follow the turn, leaving custom titles alone", () => {
  for (const title of ["Yeni sohbet", "Yeni çalışma"]) {
    assert.equal(titleForTurn(title, "  Yol\n haritası  "), "Yol haritası");
    assert.equal(titleForTurn(title, "   "), title);
    assert.equal(titleForTurn(title, "a".repeat(41) + "😀 uzantı"), "a".repeat(41) + "…");
  }
  assert.equal(titleForTurn("Ödev", "başka istek"), "Ödev");
});
