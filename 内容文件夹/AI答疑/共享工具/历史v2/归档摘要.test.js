"use strict";
const assert = require("assert");
const { summaryFromIndex, toMarkdown } = require("./归档摘要.js");

const index = {
  generated_at: "2026-11-30 15:45:00",
  subjects: {
    english: [
      { language: "english", mode: "语法", topic: "", rounds: [{ mode: "语法", topic: "" }] },
      { language: "english", mode: "其他", topic: "", rounds: [{ mode: "其他", topic: "" }, { mode: "其他", topic: "" }] }
    ],
    math: [
      { language: "math", mode: "题目讲解", topic: "极限", rounds: [{ mode: "题目讲解", topic: "极限" }] },
      { language: "math", mode: "错题诊断", topic: "积分", rounds: [{ mode: "错题诊断", topic: "积分" }] }
    ]
  }
};
const summary = summaryFromIndex(index);
assert.strictEqual(summary.subjects.english.conversations, 2);
assert.strictEqual(summary.subjects.english.rounds, 3);
assert.strictEqual(summary.subjects.english.modes["语法"], 2);assert.strictEqual(summary.subjects.math.conversations, 2);
assert.strictEqual(summary.subjects.math.topics["极限"], 2);
assert.ok(toMarkdown(summary).includes("知识类型：极限=2"));
console.log("P7_TESTS_OK");
