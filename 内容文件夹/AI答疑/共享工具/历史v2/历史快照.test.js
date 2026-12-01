"use strict";
const assert = require("assert");
const H = require("./历史核心.js");
const S = require("./历史快照.js");

const conversations = [];
for (let i = 0; i < 800; i += 1) {
  let conversation = H.buildConversation({
    subject: i % 2 ? "math" : "english",
    mode: i % 2 ? "题目讲解" : "语法",
    topic: i % 2 ? "积分" : "",
    title: "基准 " + i,
    created_at: "2026-11-30 14:00:00"
  });
  for (let round = 1; round <= 3; round += 1) {
    conversation = H.appendRound(conversation, {
      question: "问题 " + i + "-" + round,
      answer: "回答 " + i + "-" + round,
      mode: i % 2 ? "题目讲解" : "语法",
      topic: i % 2 ? "积分" : "",
      time: "2026-11-30 14:0" + round + ":00",
      usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 }
    });
  }
  conversations.push(conversation);
}

const startBuild = Date.now();
const index = S.buildIndex(conversations, "2026-11-30 14:45:00");
const buildMs = Date.now() - startBuild;

const startSerialize = Date.now();
const text = S.serialize(index);
const serializeMs = Date.now() - startSerialize;

const startDeserialize = Date.now();
const parsed = S.deserialize(text);
const deserializeMs = Date.now() - startDeserialize;

const startQuery = Date.now();
const english = S.query(parsed, { subject: "english", language: "english", mode: "语法" });
const math = S.query(parsed, { subject: "math", mode: "题目讲解", topic: "积分" });
const queryMs = Date.now() - startQuery;

assert.strictEqual(english.length, 400);
assert.strictEqual(math.length, 400);
assert.strictEqual(S.readUsage(conversations[0]).total_tokens, 90);
assert.strictEqual(S.readUsage(conversations[0]).rounds, 3);
assert.ok(index.subjects.english[0].rounds[0].round_id);
assert.ok(!Object.prototype.hasOwnProperty.call(index.subjects.english[0], "answer"), "索引不能带完整回答");

console.log(JSON.stringify({
  conversations: conversations.length,
  indexBytes: Buffer.byteLength(text),
  buildMs: buildMs,
  serializeMs: serializeMs,
  deserializeMs: deserializeMs,
  queryMs: queryMs,
  english: english.length,
  math: math.length
}, null, 2));

if (deserializeMs + queryMs > 500) {
  throw new Error("首屏快照超时：" + (deserializeMs + queryMs) + "ms");
}
console.log("P6_TESTS_OK");
