import test from "node:test";
import assert from "node:assert/strict";
import { extractThinkingTags, isVisibleMessage } from "../lib/chat/message-content.ts";
import { serializeChatMarkdown, serializeAccountBackup } from "../lib/chat/chat-export.ts";
import { wireChatMessages } from "../lib/chat/stream-message-state.ts";
import { INTRO_MESSAGE } from "../types/nexus.ts";

test("reasoning blocks are separate from visible text, even across multiple or incomplete blocks", () => {
  assert.deepEqual(extractThinkingTags(" <THINK>first</think>Ön<think>second</think>ce<think>third", "extra"), {
    thinking:"extra\n\nfirst\n\nsecond\n\nthird", cleanContent:"Önce", isThinkingOpen:true,
  });
  assert.equal(extractThinkingTags("<think>one<think>two</think>three</think>answer").cleanContent, "answer");
  assert.equal(extractThinkingTags("   literal \n").cleanContent, "   literal \n");
});

test("Markdown, backup and model history omit hidden assistant text and preserve literal user text", () => {
  const literal = "What does <think>mean</think>?";
  const messages = [
    { ...INTRO_MESSAGE, id:"copy" },
    { id:"question", role:"user", content:literal },
    { id:"hidden", role:"assistant", content:"<think>internal</think>\u200b" },
    { id:"answer", role:"assistant", content:"<think>internal</think>Result<think>unfinished", reasoning:"private" },
  ];
  const snapshot = structuredClone(messages);
  assert.equal(serializeChatMarkdown(messages), "## Sen\n\n" + literal + "\n\n---\n\n## NEXUS\n\nResult");
  assert.deepEqual(wireChatMessages(messages), [{ role:"user", content:literal }, { role:"assistant", content:"Result" }]);
  assert.deepEqual(messages, snapshot);
  const saved = JSON.parse(serializeAccountBackup("owner", [{messages}], {})).chats[0].messages;
  assert.equal(saved[1].content, literal);
  assert.equal(saved[3].content, "Result");
  assert.doesNotMatch(JSON.stringify(saved), /internal|unfinished|private/);
  assert.deepEqual(messages, snapshot);
  assert.deepEqual(messages.filter((m,i) => isVisibleMessage(m,i,null)).map(m=>m.id), ["question", "answer"]);
  assert.equal(isVisibleMessage(messages[2],2,"hidden"), true);
  assert.equal(isVisibleMessage({...messages[2], imageAssetId:"asset"},2,null), true);
});

test("empty reasoning-only messages do not consume the 50-message history budget", () => {
  const input = Array.from({length: 51}, (_,i)=>({role:"user",content:String(i)}));
  input.push({role:"assistant",content:"<think>hidden"});
  const rows=wireChatMessages(input);
  assert.equal(rows.length,50);
  assert.equal(rows[0].content,"1");
  assert.equal(rows.at(-1).content,"50");
});
