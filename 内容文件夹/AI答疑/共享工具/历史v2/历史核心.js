/*
 * 答疑历史 v2 · 核心模块
 * 纯函数：ID、记录组装、索引查询、精确删除。
 * 页面接入在后续阶段做，这里不依赖 DOM / localStorage / fetch。
 */
(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.HistoryV2 = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const VERSION = 2;
  const SUBJECTS = ["english", "math", "code", "politics", "it"];
  const CODE_LANGUAGES = ["python", "javascript", "web", "mysql", "node"];
  const CODE_LANGUAGE_NAMES = {
    python: "Python",
    javascript: "JavaScript",
    web: "HTML + CSS",
    mysql: "MySQL",
    node: "Node.js"
  };
  const ENGLISH_MODES = ["单词解释", "作文", "句子分析", "语法", "其他"];
  const MATH_MODES = ["题目讲解", "错题诊断", "概念公式", "其他"];
  const MATH_TOPICS = [
    "极限", "导数与微分", "积分", "三角函数", "矩阵",
    "向量与空间几何", "微分方程", "无穷级数", "多元函数",
    "概率统计", "其他"
  ];

  function pad(value, size) {
    return String(value).padStart(size, "0");
  }

  function nowDate(value) {
    const date = value instanceof Date ? value : (value ? new Date(value) : new Date());
    if (Number.isNaN(date.getTime())) throw new Error("无效时间");
    return date;
  }

  function timeText(value) {
    const date = nowDate(value);
    return [
      date.getFullYear(),
      pad(date.getMonth() + 1, 2),
      pad(date.getDate(), 2)
    ].join("-") + " " + [
      pad(date.getHours(), 2),
      pad(date.getMinutes(), 2),
      pad(date.getSeconds(), 2)
    ].join(":");
  }

  function idTime(value) {
    const date = nowDate(value);
    return [
      date.getFullYear(),
      pad(date.getMonth() + 1, 2),
      pad(date.getDate(), 2),
      pad(date.getHours(), 2),
      pad(date.getMinutes(), 2),
      pad(date.getSeconds(), 2)
    ].join("");
  }

  function randomToken(size) {
    const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
    let text = "";
    for (let index = 0; index < size; index += 1) {
      text += chars[Math.floor(Math.random() * chars.length)];
    }
    return text;
  }

  function normalizeSubject(subject) {
    const value = String(subject || "").trim().toLowerCase();
    const aliases = { programming: "code", 编程: "code", 编程ai: "code", 英语: "english", 数学: "math", 政治: "politics", 信息技术: "it" };
    const result = aliases[value] || value;
    if (!SUBJECTS.includes(result)) throw new Error("未知科目：" + subject);
    return result;
  }

  function normalizeLanguage(subject, language) {
    const course = normalizeSubject(subject);
    if (course === "code") {
      const value = String(language || "").trim().toLowerCase();
      if (!CODE_LANGUAGES.includes(value)) throw new Error("未知编程语言：" + language);
      return value;
    }
    return course;
  }

  function normalizeMode(subject, mode) {
    const course = normalizeSubject(subject);
    if (course === "english") {
      if (!ENGLISH_MODES.includes(mode)) throw new Error("英语分类必须是：" + ENGLISH_MODES.join(" / "));
      return mode;
    }
    if (course === "math") {
      if (!MATH_MODES.includes(mode)) throw new Error("数学问题类型必须是：" + MATH_MODES.join(" / "));
      return mode;
    }
    return "";
  }

  function normalizeTopic(subject, topic) {
    const course = normalizeSubject(subject);
    if (course !== "math") return "";
    if (!MATH_TOPICS.includes(topic)) throw new Error("数学知识类型必须是：" + MATH_TOPICS.join(" / "));
    return topic;
  }

  function usageCopy(usage) {
    if (!usage || typeof usage !== "object") return {};
    const result = {};
    Object.keys(usage).forEach(function (key) {
      const value = usage[key];
      if (typeof value === "number" || typeof value === "string" || typeof value === "boolean" || value === null) {
        result[key] = value;
      }
    });
    return result;
  }

  function createConversationId(subject, date) {
    return ["c", normalizeSubject(subject), idTime(date), randomToken(4)].join("-");
  }

  function createRoundId(conversationId, sequence) {
    if (!conversationId) throw new Error("缺少 conversation_id");
    const number = Number(sequence);
    if (!Number.isInteger(number) || number < 1) throw new Error("轮次序号必须是正整数");
    return conversationId + "-r-" + pad(number, 4);
  }

  function buildConversation(input) {
    const source = input || {};
    const subject = normalizeSubject(source.subject);
    const language = normalizeLanguage(subject, source.language);
    const mode = normalizeMode(subject, source.mode);
    const topic = normalizeTopic(subject, source.topic);
    const createdAt = source.created_at || timeText();
    const conversationId = source.conversation_id || createConversationId(subject, createdAt);
    return {
      conversation_id: conversationId,
      subject: subject,
      language: language,
      language_name: subject === "code" ? (CODE_LANGUAGE_NAMES[language] || language) : "",
      mode: mode,
      topic: topic,
      title: String(source.title || "新问题").trim() || "新问题",
      created_at: createdAt,
      updated_at: source.updated_at || createdAt,
      round_count: 0,
      deleted: false,
      rounds: []
    };
  }

  function buildRound(conversation, input) {
    if (!conversation || !conversation.conversation_id) throw new Error("缺少会话");
    const source = input || {};
    const question = String(source.question || "").trim();
    const answer = String(source.answer || "").trim();
    if (!question) throw new Error("问题不能为空");
    if (!answer) throw new Error("回答不能为空");
    const subject = normalizeSubject(source.subject || conversation.subject);
    if (subject !== conversation.subject) throw new Error("轮次科目与会话不一致");
    const language = normalizeLanguage(subject, source.language || conversation.language);
    if (language !== conversation.language) throw new Error("轮次语言与会话不一致");
    const mode = normalizeMode(subject, source.mode === undefined ? conversation.mode : source.mode);
    const topic = normalizeTopic(subject, source.topic === undefined ? conversation.topic : source.topic);
    const sequence = Number(conversation.round_count || (conversation.rounds || []).length || 0) + 1;
    const roundId = source.round_id || createRoundId(conversation.conversation_id, sequence);
    const time = source.time || timeText();
    return {
      round_id: roundId,
      conversation_id: conversation.conversation_id,
      subject: subject,
      language: language,
      mode: mode,
      topic: topic,
      question: question,
      answer: answer,
      answer_html: String(source.answer_html || ""),
      time: time,
      created_at: source.created_at || time,
      usage: usageCopy(source.usage),
      model: String(source.model || ""),
      duration_ms: Number(source.duration_ms || 0),
      token_cost: Number(source.token_cost || 0)
    };
  }

  function appendRound(conversation, input) {
    const round = buildRound(conversation, input);
    const rounds = (conversation.rounds || []).concat([round]);
    return Object.assign({}, conversation, {
      rounds: rounds,
      round_count: rounds.length,
      updated_at: round.time,
      mode: conversation.mode || round.mode,
      topic: conversation.topic || round.topic
    });
  }

  function freeze(value) {
    if (value && typeof value === "object" && !Object.isFrozen(value)) {
      Object.freeze(value);
      Object.keys(value).forEach(function (key) { freeze(value[key]); });
    }
    return value;
  }

  function toIndexEntry(conversation) {
    const rounds = (conversation.rounds || []).map(function (round) {
      return {
        round_id: round.round_id,
        time: round.time,
        mode: round.mode,
        topic: round.topic,
        question: round.question
      };
    });
    return {
      conversation_id: conversation.conversation_id,
      language: conversation.language,
      language_name: conversation.language_name || "",
      mode: conversation.mode,
      topic: conversation.topic,
      title: conversation.title,
      created_at: conversation.created_at,
      updated_at: conversation.updated_at,
      round_count: rounds.length,
      rounds: rounds
    };
  }

  function createEmptyIndex() {
    const subjects = {};
    SUBJECTS.forEach(function (subject) { subjects[subject] = []; });
    return { version: VERSION, generated_at: "", subjects: subjects };
  }

  function addToIndex(index, conversation) {
    const result = index && index.version === VERSION ? index : createEmptyIndex();
    const subject = conversation.subject;
    const list = Array.isArray(result.subjects[subject]) ? result.subjects[subject].slice() : [];
    const entry = toIndexEntry(conversation);
    const position = list.findIndex(function (item) { return item.conversation_id === entry.conversation_id; });
    if (position >= 0) list[position] = entry; else list.push(entry);
    result.subjects[subject] = list;
    return result;
  }

  function query(index, filter) {
    const source = filter || {};
    const subject = source.subject ? normalizeSubject(source.subject) : "";
    const language = subject ? String(source.language || "").trim().toLowerCase() : "";
    const mode = String(source.mode || "").trim();
    const topic = String(source.topic || "").trim();
    const list = subject && index && index.subjects && Array.isArray(index.subjects[subject])
      ? index.subjects[subject]
      : [];
    return list.filter(function (conversation) {
      if (language && conversation.language !== language) return false;
      if (!mode && !topic) return true;
      const rounds = Array.isArray(conversation.rounds) ? conversation.rounds : [];
      return rounds.some(function (round) {
        if (mode && round.mode !== mode) return false;
        if (topic && round.topic !== topic) return false;
        return true;
      });
    });
  }

  function groupMath(index) {
    const result = {};
    MATH_MODES.forEach(function (mode) {
      result[mode] = {};
      MATH_TOPICS.forEach(function (topic) { result[mode][topic] = []; });
    });
    query(index, { subject: "math" }).forEach(function (conversation) {
      (conversation.rounds || []).forEach(function (round) {
        if (result[round.mode] && result[round.mode][round.topic]) {
          result[round.mode][round.topic].push(conversation);
        }
      });
    });
    return result;
  }

  function removeRound(conversation, roundId) {
    if (!conversation || !conversation.conversation_id) throw new Error("缺少会话");
    const rounds = Array.isArray(conversation.rounds) ? conversation.rounds : [];
    const target = rounds.find(function (round) { return round.round_id === roundId; });
    if (!target) throw new Error("轮次不属于该对话：" + roundId);
    if (target.conversation_id !== conversation.conversation_id) {
      throw new Error("轮次与会话不匹配");
    }
    const nextRounds = rounds.filter(function (round) { return round.round_id !== roundId; });
    const next = Object.assign({}, conversation, {
      rounds: nextRounds,
      round_count: nextRounds.length,
      deleted: nextRounds.length === 0
    });
    return {
      conversation: next,
      deleted_round: target,
      conversation_deleted: nextRounds.length === 0
    };
  }

  function removeConversation(index, subject, conversationId) {
    const course = normalizeSubject(subject);
    const result = index && index.version === VERSION ? index : createEmptyIndex();
    const list = Array.isArray(result.subjects[course]) ? result.subjects[course] : [];
    const target = list.find(function (item) { return item.conversation_id === conversationId; });
    if (!target) throw new Error("对话不存在：" + conversationId);
    result.subjects[course] = list.filter(function (item) { return item.conversation_id !== conversationId; });
    return { index: result, deleted: target };
  }

  function createTombstone() {
    return { conversations: [], rounds: [] };
  }

  function addConversationTombstone(tombstone, conversationId) {
    const result = tombstone || createTombstone();
    if (!result.conversations.includes(conversationId)) result.conversations.push(conversationId);
    return result;
  }

  function addRoundTombstone(tombstone, conversationId, roundId) {
    const result = tombstone || createTombstone();
    const exists = result.rounds.some(function (item) {
      return item.conversation_id === conversationId && item.round_id === roundId;
    });
    if (!exists) result.rounds.push({ conversation_id: conversationId, round_id: roundId });
    return result;
  }

  return {
    VERSION: VERSION,
    SUBJECTS: SUBJECTS,
    CODE_LANGUAGES: CODE_LANGUAGES,
    CODE_LANGUAGE_NAMES: CODE_LANGUAGE_NAMES,
    ENGLISH_MODES: ENGLISH_MODES,
    MATH_MODES: MATH_MODES,
    MATH_TOPICS: MATH_TOPICS,
    timeText: timeText,
    normalizeSubject: normalizeSubject,
    normalizeLanguage: normalizeLanguage,
    normalizeMode: normalizeMode,
    normalizeTopic: normalizeTopic,
    createConversationId: createConversationId,
    createRoundId: createRoundId,
    buildConversation: buildConversation,
    buildRound: buildRound,
    appendRound: appendRound,
    freeze: freeze,
    toIndexEntry: toIndexEntry,
    createEmptyIndex: createEmptyIndex,
    addToIndex: addToIndex,
    query: query,
    groupMath: groupMath,
    removeRound: removeRound,
    removeConversation: removeConversation,
    createTombstone: createTombstone,
    addConversationTombstone: addConversationTombstone,
    addRoundTombstone: addRoundTombstone
  };
});
