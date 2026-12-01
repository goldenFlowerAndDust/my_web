/*
 * 答疑历史 v2 · 快照层
 * 首屏只读 index.json；详情按 conversation_id 懒加载。
 */
(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./历史核心.js"));
  } else {
    root.HistoryV2Snapshot = factory(root.HistoryV2);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (HistoryV2) {
  "use strict";

  if (!HistoryV2) throw new Error("缺少 HistoryV2 核心模块");

  function normalizeIndex(data) {
    const source = data && typeof data === "object" ? data : {};
    const subjects = source.subjects && typeof source.subjects === "object" ? source.subjects : {};
    const result = {
      version: HistoryV2.VERSION,
      generated_at: String(source.generated_at || ""),
      subjects: {}
    };
    HistoryV2.SUBJECTS.forEach(function (subject) {
      result.subjects[subject] = Array.isArray(subjects[subject]) ? subjects[subject].slice() : [];
    });
    return result;
  }

  function buildIndex(conversations, generatedAt) {
    let index = HistoryV2.createEmptyIndex();
    index.generated_at = generatedAt || HistoryV2.timeText();
    (conversations || []).forEach(function (conversation) {
      if (conversation && conversation.conversation_id && !conversation.deleted) {
        index = HistoryV2.addToIndex(index, conversation);
      }
    });
    return index;
  }

  function query(index, filter) {
    return HistoryV2.query(normalizeIndex(index), filter);
  }

  function readUsage(conversation) {
    const result = {
      prompt_tokens: 0,
      completion_tokens: 0,
      total_tokens: 0,
      prompt_cache_hit_tokens: 0,
      prompt_cache_miss_tokens: 0,
      rounds: 0
    };
    (conversation && conversation.rounds || []).forEach(function (round) {
      const usage = round.usage || {};
      Object.keys(result).forEach(function (key) {
        if (key === "rounds") return;
        result[key] += Number(usage[key] || 0);
      });
      result.rounds += 1;
    });
    return result;
  }

  function serialize(index) {
    return JSON.stringify(normalizeIndex(index));
  }

  function deserialize(text) {
    return normalizeIndex(JSON.parse(String(text || "{}")));
  }

  function fetchJson(url, timeoutMs) {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(function () { controller.abort(); }, Number(timeoutMs) || 5000) : null;
    return fetch(url, {
      cache: "no-store",
      signal: controller ? controller.signal : undefined
    }).then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    }).finally(function () {
      if (timer) clearTimeout(timer);
    });
  }

  function loadIndex(url, timeoutMs) {
    return fetchJson(url, timeoutMs).then(normalizeIndex);
  }

  function loadConversation(baseUrl, conversationId, timeoutMs) {
    if (!conversationId) return Promise.reject(new Error("缺少 conversation_id"));
    const base = String(baseUrl || "").replace(/\/+$/, "");
    return fetchJson(base + "/" + encodeURIComponent(conversationId) + ".json", timeoutMs)
      .then(function (data) {
        const conversation = data && data.conversation ? data.conversation : data;
        if (!conversation || conversation.conversation_id !== conversationId) {
          throw new Error("对话文件 ID 不匹配");
        }
        return conversation;
      });
  }

  return {
    normalizeIndex: normalizeIndex,
    buildIndex: buildIndex,
    query: query,
    readUsage: readUsage,
    serialize: serialize,
    deserialize: deserialize,
    loadIndex: loadIndex,
    loadConversation: loadConversation
  };
});
