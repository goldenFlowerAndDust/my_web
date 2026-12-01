"use strict";
const assert = require("assert");
const H = require("./历史核心.js");

function mustThrow(fn, label) {
  let threw = false;
  try { fn(); } catch (error) { threw = true; }
  assert.ok(threw, label + " 应该抛错");
}

// 1. 英语 5 分类，不做默认回填
const english = H.buildConversation({
  subject: "english",
  mode: "单词解释",
  title: "英语基础",
  created_at: "2026-11-30 09:00:00"
});
assert.strictEqual(english.language, "english");
assert.strictEqual(english.mode, "单词解释");
assert.strictEqual(H.ENGLISH_MODES.join(","), "单词解释,作文,句子分析,语法,其他");

const english2 = H.appendRound(english, {
  question: "这个词怎么用？",
  answer: "这样用。",
  mode: "语法",
  time: "2026-11-30 09:01:00",
  usage: { prompt_tokens: 11, completion_tokens: 22, total_tokens: 33, prompt_cache_hit_tokens: 4 },
  model: "deepseek-chat",
  duration_ms: 1234,
  token_cost: 0.0001
});
assert.strictEqual(english.rounds.length, 0, "原会话不能被修改");
assert.strictEqual(english2.rounds.length, 1);
assert.strictEqual(english2.rounds[0].mode, "语法");
assert.strictEqual(english2.rounds[0].usage.total_tokens, 33);
assert.strictEqual(english2.rounds[0].token_cost, 0.0001);
assert.ok(english2.rounds[0].round_id.startsWith(english2.conversation_id + "-r-"));

const english3 = H.appendRound(english2, {
  question: "另一个问题",
  answer: "另一个回答",
  mode: "其他",
  time: "2026-11-30 09:02:00"
});
assert.strictEqual(H.removeRound(english3, english2.rounds[0].round_id).conversation.rounds.length, 1);
mustThrow(function () { H.removeRound(english3, "other-conversation-r-0001"); }, "错轮次");
mustThrow(function () { H.buildConversation({ subject: "english", mode: "语法/其他" }); }, "旧合并分类");
mustThrow(function () { H.buildConversation({ subject: "math", mode: "题目讲解", topic: "未知知识" }); }, "未知数学知识");

// 2. 数学 mode 外层 + topic 内层
const math = H.buildConversation({
  subject: "math",
  mode: "题目讲解",
  topic: "极限",
  title: "极限题",
  created_at: "2026-11-30 09:10:00"
});
const math2 = H.appendRound(math, {
  question: "求极限",
  answer: "等于 1",
  mode: "题目讲解",
  topic: "极限",
  time: "2026-11-30 09:11:00"
});
const math3 = H.appendRound(math2, {
  question: "积分题",
  answer: "这样积",
  mode: "概念公式",
  topic: "积分",
  time: "2026-11-30 09:12:00"
});
assert.strictEqual(math3.rounds.length, 2);
let index = H.createEmptyIndex();
index = H.addToIndex(index, english3);
index = H.addToIndex(index, math3);
assert.strictEqual(H.query(index, { subject: "english", language: "english", mode: "语法" }).length, 1);
assert.strictEqual(H.query(index, { subject: "english", language: "english", mode: "作文" }).length, 0);
assert.strictEqual(H.query(index, { subject: "math", mode: "题目讲解", topic: "极限" }).length, 1);
assert.strictEqual(H.query(index, { subject: "math", mode: "题目讲解", topic: "积分" }).length, 0);
const grouped = H.groupMath(index);
assert.strictEqual(grouped["概念公式"]["积分"].length, 1);
assert.strictEqual(grouped["题目讲解"]["极限"].length, 1);

// 3. 编程语言严格匹配
const code = H.buildConversation({
  subject: "code",
  language: "python",
  title: "Python",
  created_at: "2026-11-30 09:20:00"
});
const code2 = H.appendRound(code, { question: "列表", answer: "元组", time: "2026-11-30 09:21:00" });
assert.strictEqual(code2.language, "python");
assert.strictEqual(code2.language_name, "Python");
mustThrow(function () { H.buildConversation({ subject: "code", language: "html" }); }, "未知语言");
const web = H.buildConversation({
  subject: "code",
  language: "web",
  title: "HTML",
  created_at: "2026-11-30 09:22:00"
});
const web2 = H.appendRound(web, { question: "标签", answer: "属性", time: "2026-11-30 09:23:00" });
index = H.addToIndex(index, code2);
index = H.addToIndex(index, web2);
assert.strictEqual(H.query(index, { subject: "code", language: "python" }).length, 1);
assert.strictEqual(H.query(index, { subject: "code", language: "web" }).length, 1);
assert.strictEqual(H.query(index, { subject: "code", language: "node" }).length, 0);

// 4. 精确删轮次 / 删对话
const removed = H.removeRound(math3, math3.rounds[1].round_id);
assert.strictEqual(removed.conversation.rounds.length, 1);
assert.strictEqual(removed.deleted_round.round_id, math3.rounds[1].round_id);
assert.strictEqual(removed.conversation_deleted, false);
const removedLast = H.removeRound(removed.conversation, removed.conversation.rounds[0].round_id);
assert.strictEqual(removedLast.conversation_deleted, true);
const removedConversation = H.removeConversation(index, "english", english3.conversation_id);
assert.strictEqual(H.query(removedConversation.index, { subject: "english" }).length, 0);
mustThrow(function () { H.removeConversation(index, "english", "missing"); }, "不存在对话");

// 5. 墓碑
let tomb = H.createTombstone();
tomb = H.addRoundTombstone(tomb, math3.conversation_id, math3.rounds[0].round_id);
tomb = H.addRoundTombstone(tomb, math3.conversation_id, math3.rounds[0].round_id);
assert.strictEqual(tomb.rounds.length, 1);
tomb = H.addConversationTombstone(tomb, math3.conversation_id);
assert.strictEqual(tomb.conversations[0], math3.conversation_id);

// 6. ID 唯一性
const ids = new Set();
for (let i = 0; i < 100; i += 1) ids.add(H.createConversationId("math"));
assert.strictEqual(ids.size, 100);

console.log("P1_TESTS_OK");
