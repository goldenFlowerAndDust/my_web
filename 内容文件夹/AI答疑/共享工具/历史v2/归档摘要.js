/*
 * 答疑历史 v2 · 归档分类摘要
 * 输入 index.json，输出按科目/语言/问题类型/知识类型的对话与轮次计数。
 */
"use strict";

function summaryFromIndex(index) {
  const source = index && index.subjects ? index.subjects : {};
  const result = { generated_at: index && index.generated_at || "", subjects: {} };
  Object.keys(source).forEach(function (subject) {
    const conversations = Array.isArray(source[subject]) ? source[subject] : [];
    const languages = {};
    const modes = {};
    const topics = {};
    let rounds = 0;
    conversations.forEach(function (conversation) {
      const language = conversation.language || "";
      const mode = conversation.mode || "";
      const topic = conversation.topic || "";
      languages[language] = (languages[language] || 0) + 1;
      modes[mode] = (modes[mode] || 0) + 1;
      topics[topic] = (topics[topic] || 0) + 1;
      const roundList = Array.isArray(conversation.rounds) ? conversation.rounds : [];
      rounds += roundList.length;
      roundList.forEach(function (round) {
        const roundMode = round.mode || "";
        const roundTopic = round.topic || "";
        modes[roundMode] = (modes[roundMode] || 0) + 1;
        topics[roundTopic] = (topics[roundTopic] || 0) + 1;
      });
    });
    result.subjects[subject] = {
      conversations: conversations.length,
      rounds: rounds,
      languages: languages,
      modes: modes,
      topics: topics
    };
  });
  return result;
}

function toMarkdown(summary) {
  const lines = ["# 答疑历史分类摘要", "", "生成时间：" + (summary.generated_at || "未记录"), ""];
  Object.keys(summary.subjects).sort().forEach(function (subject) {
    const item = summary.subjects[subject];
    lines.push("## " + subject, "");
    lines.push("- 对话：" + item.conversations + "，轮次：" + item.rounds);
    lines.push("- 语言：" + formatCounts(item.languages));
    lines.push("- 问题类型：" + formatCounts(item.modes));
    lines.push("- 知识类型：" + formatCounts(item.topics));
    lines.push("");
  });
  return lines.join("\n");
}

function formatCounts(counts) {
  const keys = Object.keys(counts || {}).sort();
  if (!keys.length) return "无";
  return keys.map(function (key) { return (key || "未分类") + "=" + counts[key]; }).join("，");
}

module.exports = { summaryFromIndex: summaryFromIndex, toMarkdown: toMarkdown };
