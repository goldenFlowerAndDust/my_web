(function () {
    "use strict";

    // 只读静态月索引：先加载目录，再加载当月摘要；详情点击后才请求 chunk。
    var script = document.currentScript;
    var sourceList = document.getElementById("history-list") || document.getElementById("historyList");
    var generatedHost = false;
    if (!sourceList) {
        var host = document.querySelector("main") || document.body;
        var section = document.createElement("section");
        section.className = "month-history-embedded";
        section.id = "ai-history";
        section.innerHTML = '<div class="month-history-head"><p class="month-history-kicker">AI HISTORY</p>' +
            "<h2>AI 历史记录</h2><p>按月份和日期查看历史问答，点击后才加载完整回答。</p></div>";
        if (isDarkTheme()) section.classList.add("month-history-dark");
        host.appendChild(section);
        sourceList = document.createElement("div");
        sourceList.className = "month-history-source";
        section.appendChild(sourceList);
        generatedHost = true;
    }
    var list = null;
    var subject = (script && script.dataset.subject) ||
        document.body.getAttribute("data-history-subject") || "";
    if (!subject) {
        var path = decodeURIComponent(location.pathname);
        subject = /数学答疑/.test(path) ? "math"
            : (/编程语言AI/.test(path) ? "code"
            : (/信息技术答疑/.test(path) ? "it"
            : (/政治答疑/.test(path) ? "politics" : "english")));
    }
    var languageFilter = (script && script.dataset.language) || "";
    var historyRoot = script && script.src
        ? new URL("../../历史记录/月份/", script.src)
        : new URL("../历史记录/月份/", location.href);

    function isDarkTheme() {
        if (document.documentElement.dataset.theme === "dark") return true;
        try {
            var bg = getComputedStyle(document.body).backgroundColor || "";
            var match = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/);
            if (match) {
                var alpha = match[4] === undefined ? 1 : Number(match[4]);
                if (alpha < 0.5) return false;
                var luminance = 0.299 * Number(match[1]) + 0.587 * Number(match[2]) + 0.114 * Number(match[3]);
                return luminance < 95;
            }
        } catch (error) { /* ignore */ }
        return false;
    }
    var MODE_TABS = {
        english: [["all", "全部"], ["单词解释", "单词解释"], ["句子分析", "句子分析"], ["作文", "作文"], ["语法", "语法"], ["其他", "其他"]],
        math: [["all", "全部"], ["题目讲解", "题目讲解"], ["错题诊断", "错题分析"], ["概念公式", "概念公式"], ["其他", "其他"]],
        politics: [["all", "全部"], ["概念辨析", "概念辨析"], ["材料分析", "材料分析"], ["时政热点", "时政热点"], ["其他", "其他"]],
        it: [["all", "全部"], ["基础概念", "基础概念"], ["操作题", "操作题"], ["编程题", "编程题"], ["其他", "其他"]]
    };
    var MATH_TOPICS = [
        "极限", "导数与微分", "积分", "三角函数", "矩阵",
        "向量与空间几何", "微分方程", "无穷级数", "多元函数", "概率统计", "其他"
    ];
    var state = {
        months: [],
        month: "",
        monthIndex: null,
        chunks: {},
        cards: [],
        selectedId: "",
        language: "",
        category: "all",
        topic: "all",
        loading: false,
        remoteMode: false,
        v2Mode: false,
        remoteWindows: {},
        remoteSummaries: []
    };

    var DELETED_KEY = "aiTutor.historyDeleted.v1";

    function readDeletedHistory() {
        try {
            var data = JSON.parse(localStorage.getItem(DELETED_KEY) || "{}");
            return {
                windows: Array.isArray(data.windows) ? data.windows : [],
                rounds: Array.isArray(data.rounds) ? data.rounds : []
            };
        } catch (error) {
            return { windows: [], rounds: [] };
        }
    }

    function writeDeletedHistory(data) {
        try {
            localStorage.setItem(DELETED_KEY, JSON.stringify({
                windows: Array.from(new Set(data.windows)).slice(-300),
                rounds: Array.from(new Set(data.rounds)).slice(-600)
            }));
        } catch (error) { /* ignore */ }
    }

    function markDeletedWindow(id) {
        if (!id) return;
        var data = readDeletedHistory();
        data.windows.push(String(id));
        writeDeletedHistory(data);
    }

    function markDeletedRound(id, round) {
        if (!id) return;
        var data = readDeletedHistory();
        data.rounds.push(String(id) + "|" + String(Number(round) || 0));
        writeDeletedHistory(data);
    }

    function pruneDeletedWindows(windows) {
        var deleted = readDeletedHistory();
        return (windows || []).map(function (item) {
            if (!item || !item.id) return item;
            if (deleted.windows.indexOf(String(item.id)) >= 0) return null;
            var roundKeys = deleted.rounds.filter(function (key) {
                return key.indexOf(String(item.id) + "|") === 0;
            });
            if (!roundKeys.length) return item;
            var copy = Object.assign({}, item);
            var messages = Array.isArray(copy.messages) ? copy.messages.slice() : [];
            roundKeys.map(function (key) { return Number(key.split("|")[1]); })
                .sort(function (a, b) { return b - a; })
                .forEach(function (round) {
                    var start = Math.max(0, Number(round) || 0) * 2;
                    if (start + 1 < messages.length) messages.splice(start, 2);
                });
            copy.messages = messages;
            copy.rounds = Math.floor(messages.length / 2);
            if (!copy.rounds) return null;
            var firstUser = messages.find(function (message) { return message && message.role === "user"; });
            if (firstUser) copy.title = String(firstUser.content || copy.title || "新对话").slice(0, 120);
            return copy;
        }).filter(Boolean);
    }

    function base(relative) {
        return new URL(relative, historyRoot).toString();
    }

    function cloudMode() {
        var remote = window.__AI_CONVERSATION_REMOTE__;
        return Boolean(remote && remote.base && !/^(https?:\/\/)?(127\.0\.0\.1|localhost)(:|\/|$)/.test(remote.base));
    }

    function clearBefore() {
        try {
            return String(localStorage.getItem("aiTutor.historyClearBefore") || "").trim();
        } catch (error) {
            return "";
        }
    }

    function timeValue(value) {
        var text = String(value || "").trim();
        if (!text) return NaN;
        return Date.parse(text.replace(" ", "T"));
    }

    function isAfterClear(item) {
        var cutoff = clearBefore();
        if (!cutoff) return true;
        var cutoffMs = timeValue(cutoff);
        if (isNaN(cutoffMs)) return true;
        var stamp = String((item && (item.updated_at || item.created_at)) || "").trim();
        if (!stamp) return true;
        var stampMs = timeValue(stamp);
        if (isNaN(stampMs)) return true;
        return stampMs > cutoffMs;
    }

    function remoteMoney(value) {
        if (!value) return "≈RMB 0.000000";
        var text = Number(value) < 0.01 ? value.toFixed(6) : (Number(value) < 1 ? value.toFixed(4) : value.toFixed(2));
        return "≈RMB " + text;
    }

    function dedupeMessagePairs(messages) {
        var out = [];
        var list = Array.isArray(messages) ? messages : [];
        for (var i = 0; i + 1 < list.length; i += 2) {
            var user = list[i];
            var assistant = list[i + 1];
            if (!user || !assistant || user.role !== "user" || assistant.role !== "assistant") continue;
            var prevUser = out.length >= 2 ? out[out.length - 2] : null;
            var prevAssistant = out.length >= 2 ? out[out.length - 1] : null;
            var same = prevUser && prevAssistant &&
                String(prevUser.content || "") === String(user.content || "") &&
                String(prevAssistant.content || "") === String(assistant.content || "");
            if (!same) out.push(user, assistant);
        }
        return out;
    }

    function summarizeRemoteWindow(windowData) {
        var messages = dedupeMessagePairs(windowData.messages);
        var questions = [];
        var roundTokens = [];
        var roundCosts = [];
        var totalTokens = 0;
        var totalCost = 0;
        messages.forEach(function (message) {
            if (message.role === "user") {
                questions.push(String(message.content || ""));
                return;
            }
            if (message.role !== "assistant") return;
            var usage = message.usage && typeof message.usage === "object" ? message.usage : {};
            var prompt = Number(usage.prompt_tokens || 0);
            var completion = Number(usage.completion_tokens || 0);
            var tokens = Number(usage.total_tokens || 0) || prompt + completion;
            var hit = Number(usage.prompt_cache_hit_tokens || 0);
            var miss = Number(usage.prompt_cache_miss_tokens || 0);
            if (!hit && !miss) miss = prompt;
            var cost = (hit / 1000000) * 0.5 + (miss / 1000000) * 2 + (completion / 1000000) * 8;
            roundTokens.push(tokens);
            roundCosts.push(remoteMoney(cost));
            totalTokens += tokens;
            totalCost += cost;
        });
        var copy = Object.assign({}, windowData);
        copy.id = windowData.id;
        copy.title = String(windowData.title || questions[0] || "新对话");
        copy.questions = questions;
        copy.rounds = Math.floor(messages.length / 2);
        copy.tokens = totalTokens;
        copy.cost_text = remoteMoney(totalCost);
        copy.round_tokens = roundTokens;
        copy.round_cost_texts = roundCosts;
        return copy;
    }

    function renderRemoteMonths() {
        var current = new Date();
        var currentMonth = current.getFullYear() + "-" + String(current.getMonth() + 1).padStart(2, "0");
        state.months = Object.keys(state.remoteSummaries.reduce(function (out, item) {
            var month = String(item.updated_at || item.created_at || "").slice(0, 7);
            if (!month) month = "未知";
            out[month] = (out[month] || 0) + 1;
            return out;
        }, {})).sort().reverse().map(function (month) {
            return { month: month, count: state.remoteSummaries.filter(function (item) {
                return String(item.updated_at || item.created_at || "").slice(0, 7) === month;
            }).length };
        });
        if (!state.months.length) return false;
        state.month = state.months.some(function (item) { return item.month === currentMonth; })
            ? currentMonth : state.months[0].month;
        renderMonths();
        loadRemoteMonth(state.month);
        return true;
    }

    function loadRemoteMonth(month) {
        state.month = month;
        state.monthIndex = {
            windows: state.remoteSummaries.filter(function (item) {
                return String(item.updated_at || item.created_at || "").slice(0, 7) === month;
            })
        };
        renderLanguageOptions();
        renderTopicOptions();
        renderSummaries();
    }

    function applyRemoteDocument(document) {
        var windows = document && document.windows ? document.windows : {};
        var listItems = Object.keys(windows).map(function (id) {
            var item = summarizeRemoteWindow(Object.assign({ id: id }, windows[id] || {}));
            return item;
        }).filter(function (item) { return item.rounds > 0 && isAfterClear(item); });
        state.remoteMode = true;
        state.v2Mode = false;
        state.remoteWindows = windows;
        state.remoteSummaries = listItems;
        state.monthIndex = null;
        state.chunks = {};
        if (!listItems.length) {
            // 云端确实是空：显示空，不回退旧静态历史。
            var countEl = document.getElementById("month-history-count");
            if (countEl) countEl.textContent = (state.month || "") + " · 0 个对话";
            renderEmpty("这个月还没有历史记录。");
            return true;
        }
        return renderRemoteMonths();
    }

    function cloudCacheKey() {
        return "aiTutor.cloudHistory.session." + subject;
    }

    function readCloudCache() {
        try {
            var raw = sessionStorage.getItem(cloudCacheKey());
            if (!raw) return null;
            var data = JSON.parse(raw);
            return data && data.document && data.document.windows ? data.document : null;
        } catch (error) {
            return null;
        }
    }

    function writeCloudCache(document) {
        try {
            sessionStorage.setItem(cloudCacheKey(), JSON.stringify({ saved_at: new Date().toISOString(), document: document }));
        } catch (error) { /* 配额满时不影响 KV 历史 */ }
    }

    function loadRemoteHistory(useCache) {
        if (!window.ConversationStore || !window.ConversationStore.remoteDocument) return Promise.resolve(false);
        var hadCache = false;
        if (useCache) {
            var cached = readCloudCache();
            if (cached && applyRemoteDocument(cached)) hadCache = true;
        }
        // 缓存只负责先出画面；必须继续向云端刷新，删除/筛选才不会显示旧数据。
        return window.ConversationStore.remoteDocument().then(function (document) {
            if (!document) return hadCache;
            var applied = applyRemoteDocument(document);
            writeCloudCache(document);
            return applied;
        }).catch(function () { return hadCache; });
    }

    function escapeHtml(value) {
        return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
        });
    }

    function questionHtml(text) {
        if (window.TutorRenderQuestion) return window.TutorRenderQuestion(text);
        return escapeHtml(text);
    }

    function answerHtml(text) {
        if (window.TutorRenderAnswer) return window.TutorRenderAnswer(text);
        return simpleMarkdown(text);
    }

    function simpleMarkdown(markdown) {
        var source = String(markdown || "").replace(/\r\n/g, "\n");
        var codeBlocks = [];
        source = source.replace(/```[A-Za-z0-9_+-]*\n([\s\S]*?)```/g, function (_, code) {
            codeBlocks.push("<pre><code>" + escapeHtml(code.replace(/\n$/, "")) + "</code></pre>");
            return "\n@@HISTORY_CODE_" + (codeBlocks.length - 1) + "@@\n";
        });
        var mathBlocks = [];
        source = source.replace(/\$\$([\s\S]*?)\$\$|\\\[([\s\S]*?)\\\]/g, function (match) {
            mathBlocks.push(match);
            return "\n@@HISTORY_MATH_" + (mathBlocks.length - 1) + "@@\n";
        });
        source = escapeHtml(source);
        source = source.replace(/`([^`\n]+)`/g, "<code>$1</code>");
        source = source.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
        var lines = source.split("\n");
        var out = [];
        var list = "";
        var paragraph = [];
        function flushParagraph() {
            if (paragraph.length) {
                out.push("<p>" + paragraph.join("<br>") + "</p>");
                paragraph = [];
            }
        }
        function closeList() {
            if (list) { out.push("</" + list + ">"); list = ""; }
        }
        lines.forEach(function (line) {
            var textLine = line.trim();
            var code = textLine.match(/^@@HISTORY_CODE_(\d+)@@$/);
            if (code) {
                flushParagraph(); closeList();
                out.push(codeBlocks[Number(code[1])] || "");
                return;
            }
            if (!textLine) { flushParagraph(); closeList(); return; }
            var mathBlock = textLine.match(/^@@HISTORY_MATH_(\d+)@@$/);
            if (mathBlock) {
                flushParagraph(); closeList();
                out.push('<div class="history-math-raw">' + escapeHtml(mathBlocks[Number(mathBlock[1])] || "") + "</div>");
                return;
            }
            var heading = textLine.match(/^(#{1,4})\s+(.*)$/);
            if (heading) {
                flushParagraph(); closeList();
                var level = heading[1].length <= 2 ? 2 : heading[1].length;
                out.push("<h" + level + ">" + heading[2] + "</h" + level + ">");
                return;
            }
            var bullet = textLine.match(/^[-*]\s+(.*)$/);
            if (bullet) {
                flushParagraph();
                if (list !== "ul") { closeList(); out.push("<ul>"); list = "ul"; }
                out.push("<li>" + bullet[1] + "</li>");
                return;
            }
            var numbered = textLine.match(/^\d+[.)]\s+(.*)$/);
            if (numbered) {
                flushParagraph();
                if (list !== "ol") { closeList(); out.push("<ol>"); list = "ol"; }
                out.push("<li>" + numbered[1] + "</li>");
                return;
            }
            paragraph.push(textLine);
        });
        flushParagraph(); closeList();
        return out.join("");
    }

    function fetchJson(url) {
        return fetch(url, { cache: "no-store" }).then(function (response) {
            if (!response.ok) throw new Error("HTTP " + response.status);
            return response.json();
        });
    }

    function insertToolbar() {
        if (list) return;
        var panel = sourceList.parentElement;
        if (isDarkTheme()) panel.classList.add("month-history-dark");
        list = document.createElement("div");
        list.id = "month-history-list";
        list.className = "month-history-list";
        panel.insertBefore(list, sourceList.nextSibling);
        sourceList.style.display = "none";
        var empty = document.getElementById("history-empty");
        if (empty) empty.style.display = "none";
        var oldCount = document.getElementById("history-count");
        if (oldCount) oldCount.style.display = "none";
        var oldTabs = document.getElementById("history-tabs") || document.querySelector(".history-tabs");
        if (oldTabs) oldTabs.style.display = "none";
        document.querySelectorAll(".history-query, .history-actions").forEach(function (node) {
            node.style.display = "none";
        });
        ["historySearch", "historyDate", "exportHistory", "refreshHistory", "historyCount", "historyDateLabel"].forEach(function (id) {
            var node = document.getElementById(id);
            if (node) node.style.display = "none";
        });
        var desc = document.querySelector(".history-desc");
        if (desc) desc.textContent = "按月份加载摘要；点击“查看回答”后才读取该对话详情。";
        var oldArchive = document.querySelector('.hub-section[data-section="ai-history"]');
        if (oldArchive) oldArchive.style.display = "none";

        var toolbar = document.createElement("div");
        toolbar.id = "month-history-toolbar";
        toolbar.className = "month-history-toolbar";
        toolbar.innerHTML =
            '<label class="month-history-label">月份' +
            '<select id="month-history-select" aria-label="选择历史月份"></select></label>' +
            (subject === "code" && !languageFilter
                ? '<label class="month-history-label">语言<select id="month-history-language-select" aria-label="选择编程语言"><option value="">全部语言</option></select></label>'
                : "") +
            (subject === "math"
                ? '<label class="month-history-label">知识分类<select id="month-history-topic-select" aria-label="选择知识分类"><option value="all">全部</option></select></label>'
                : "") +
            '<span id="month-history-count" class="month-history-count"></span>' +
            '<span id="month-history-note" class="month-history-note">先读月份索引，点开对话再读回答</span>';
        panel.insertBefore(toolbar, sourceList);

        var select = document.getElementById("month-history-select");
        select.addEventListener("change", function () {
            loadMonth(select.value);
        });
        var lang = document.getElementById("month-history-language-select");
        if (lang) lang.addEventListener("change", function () {
            state.language = lang.value;
            var appLang = document.getElementById("languageSelect");
            if (appLang) appLang.value = lang.value;
            renderSummaries();
        });
        // 数学：知识分类下拉（与题目类型按钮同时生效）
        var topicSel = document.getElementById("month-history-topic-select");
        if (topicSel) topicSel.addEventListener("change", function () {
            state.topic = topicSel.value;
            renderSummaries();
        });
        var appLanguage = document.getElementById("languageSelect");
        if (appLanguage) {
            state.language = appLanguage.value || state.language;
            appLanguage.addEventListener("change", function () {
                state.language = appLanguage.value;
                if (lang) lang.value = appLanguage.value;
                renderSummaries();
            });
        }
        if (MODE_TABS[subject]) {
            var categories = document.createElement("div");
            categories.id = "month-history-categories";
            categories.className = "month-history-categories";
            categories.innerHTML = MODE_TABS[subject].map(function (item) {
                return '<button type="button" data-category="' + escapeHtml(item[0]) + '"' +
                    (item[0] === state.category ? ' class="is-active"' : "") + ">" + escapeHtml(item[1]) + "</button>";
            }).join("");
            toolbar.appendChild(categories);
            categories.addEventListener("click", function (event) {
                var button = event.target.closest("[data-category]");
                if (!button) return;
                state.category = button.getAttribute("data-category");
                Array.from(categories.querySelectorAll("[data-category]")).forEach(function (item) {
                    item.classList.toggle("is-active", item === button);
                });
                renderSummaries();
            });
        }
    }

    function renderEmpty(text) {
        var card = document.createElement("div");
        card.className = "month-history-empty";
        card.textContent = text;
        list.innerHTML = "";
        list.appendChild(card);
        list.style.display = "";
        document.getElementById("month-history-count").textContent = "";
    }

    function renderMonths() {
        var select = document.getElementById("month-history-select");
        select.innerHTML = state.months.map(function (item) {
            return '<option value="' + escapeHtml(item.month) + '">' +
                escapeHtml(item.month) + "（" + Number(item.count || 0) + " 个对话）</option>";
        }).join("");
        if (state.month) select.value = state.month;
    }

    function renderTopicOptions() {
        var sel = document.getElementById("month-history-topic-select");
        if (!sel) return;
        var seen = {};
        ((state.monthIndex && state.monthIndex.windows) || []).forEach(function (item) {
            var value = String(item.topic || "").trim();
            if (value) seen[value] = true;
        });
        // 数学始终展示完整知识枚举；没有记录也允许选，不能退化成只有“全部”。
        var values = subject === "math"
            ? MATH_TOPICS.slice()
            : Object.keys(seen).sort();
        var current = state.topic;
        sel.innerHTML = '<option value="all">全部</option>' +
            values.map(function (value) {
                return '<option value="' + escapeHtml(value) + '">' + escapeHtml(value) + "</option>";
            }).join("");
        sel.value = values.indexOf(current) >= 0 ? current : "all";
        state.topic = sel.value;
    }

    function renderLanguageOptions() {        var select = document.getElementById("month-history-language-select");
        if (!select) return;
        var seen = {};
        (state.monthIndex && state.monthIndex.windows || []).forEach(function (item) {
            var value = String(item.language || "");
            if (!value) return;
            seen[value] = String(item.language_name || value);
        });
        var current = select.value;
        select.innerHTML = '<option value="">全部语言</option>' + Object.keys(seen).sort().map(function (value) {
            return '<option value="' + escapeHtml(value) + '">' + escapeHtml(seen[value]) + "</option>";
        }).join("");
        select.value = seen[current] ? current : (state.language && seen[state.language] ? state.language : "");
        state.language = select.value;
    }

    function renderSummaries() {
        list.innerHTML = "";
        var windows = pruneDeletedWindows((state.monthIndex && state.monthIndex.windows) || []);
        windows = windows.filter(function (item) {
            return (!item.subject || String(item.subject) === subject) && isAfterClear(item);
        });
        if (MODE_TABS[subject] && state.category !== "all") {
            windows = windows.filter(function (item) {
                return String(item.mode || "") === state.category;
            });
        }
        // 数学：知识分类与题目类型两个条件必须同时满足
        if (subject === "math" && state.topic && state.topic !== "all") {
            windows = windows.filter(function (item) {
                return String(item.topic || "") === state.topic;
            });
        }
        var activeLanguage = languageFilter || state.language;
        if (activeLanguage) {
            windows = windows.filter(function (item) {
                return String(item.language || "") === activeLanguage;
            });
        }
        document.getElementById("month-history-count").textContent =
            state.month + " · " + windows.length + " 个对话";
        if (!windows.length) {
            renderEmpty(state.category !== "all" ? "这个分类下还没有记录。" : "这个月还没有历史记录。");
            return;
        }
        var lastDate = "";
        function metaText(item, roundIndex) {
            var hasRound = Array.isArray(item.round_tokens) && item.round_tokens.length > roundIndex;
            var tokens = hasRound ? Number(item.round_tokens[roundIndex] || 0) : Number(item.tokens || 0);
            var costText = Array.isArray(item.round_cost_texts) && item.round_cost_texts.length > roundIndex
                ? item.round_cost_texts[roundIndex]
                : (item.cost_text || "");
            var tokenText = tokens > 0 ? tokens.toLocaleString("zh-CN") + " tokens · " : "";
            var moneyText = costText ? costText + " · " : "";
            return tokenText + moneyText + (item.updated_at || item.created_at || "") + " · " + Number(item.rounds || 0) + " 轮";
        }

        windows.forEach(function (item) {
            var date = String(item.updated_at || item.created_at || "").slice(0, 10);
            if (date && date !== lastDate) {
                var day = document.createElement("h3");
                day.className = "month-history-day";
                day.textContent = date;
                day.style.setProperty("color", isDarkTheme() ? "#f5fbff" : "#14202e", "important");
                day.style.setProperty("font-weight", "700", "important");
                list.appendChild(day);
                lastDate = date;
            }
            var card = document.createElement("article");
            card.className = "month-history-card";
            card.setAttribute("data-window-id", item.id);
            var initialRound = Math.max(0, Number(item.rounds || 1) - 1);
            var initialQuestion = (Array.isArray(item.questions) && item.questions[initialRound]) || item.title || "（无问题）";
            card.innerHTML =
                '<div class="month-history-card-head">' +
                '<span class="month-history-card-title">' + questionHtml(initialQuestion) + "</span>" +
                '<span class="month-history-card-meta">' + escapeHtml(metaText(item, initialRound)) + "</span>" +
                "</div>" +
                '<div class="month-history-card-actions">' +
                (Number(item.rounds || 0) > 0
                    ? '<select class="month-history-round-select" aria-label="选择这个对话的轮次">' +
                      Array.from({ length: Number(item.rounds || 0) }, function (_, i) {
                          return '<option value="' + i + '">第' + (i + 1) + '轮</option>';
                      }).join("") + "</select>"
                    : "") +
                '<button type="button" class="month-history-open">查看回答</button>' +
                '<button type="button" class="month-history-cost" title="显示当前对话花费的 token 以及对应 RMB">显示花费</button>' +
                '<button type="button" class="month-history-delete-round">删除本轮</button>' +
                '<button type="button" class="month-history-delete">删除对话</button>' +
                (window.TutorTabs && window.TutorTabs.resumeConversation
                    ? '<button type="button" class="month-history-resume">继续提问</button>'
                    : (window.ProgrammingResumeWindow
                        ? '<button type="button" class="month-history-resume">继续提问</button>' : "")) +
                "</div>" +
                '<div class="month-history-cost-panel" hidden></div>' +
                '<div class="month-history-detail" hidden></div>';

            var roundSelect = card.querySelector(".month-history-round-select");
            if (roundSelect) {
                roundSelect.value = String(initialRound);
                roundSelect.addEventListener("change", function () {
                    var selected = Number(roundSelect.value) || 0;
                    var title = card.querySelector(".month-history-card-title");
                    var text = (Array.isArray(item.questions) && item.questions[selected]) || item.title || "（无问题）";
                    if (title) {
                        title.innerHTML = questionHtml(text);
                        if (window.TutorRenderMath) window.TutorRenderMath(title);
                    }
                    var meta = card.querySelector(".month-history-card-meta");
                    if (meta) meta.textContent = metaText(item, selected);
                    var detail = card.querySelector(".month-history-detail");
                    if (!detail.hidden) toggleDetail(card, item, true);
                });
            }
            card.querySelector(".month-history-open").addEventListener("click", function () {
                toggleDetail(card, item);
            });
            var costButton = card.querySelector(".month-history-cost");
            var costPanel = card.querySelector(".month-history-cost-panel");
            if (costButton && costPanel) {
                var costSummary = Number(item.tokens || 0) > 0
                    ? "当前对话共 " + Number(item.tokens).toLocaleString("zh-CN") + " tokens · " + (item.cost_text || "≈RMB 0.000000")
                    : "当前对话暂无 token 记录";
                costPanel.textContent = costSummary;
                costButton.addEventListener("click", function () {
                    var show = costPanel.hidden;
                    costPanel.hidden = !show;
                    costButton.textContent = show ? "隐藏花费" : "显示花费";
                });
            }
            var resume = card.querySelector(".month-history-resume");
            if (resume) resume.addEventListener("click", function () {
                loadChunk(item).then(function (data) {
                    var windowData = (data.windows || {})[item.id];
                    if (!windowData) return;
                    // 始终从完整历史的最后一轮继续；下拉选择只用于查看旧轮次。
                    var fullRounds = Math.max(1, Math.ceil((windowData.messages || []).length / 2), Number(windowData.rounds || 0));
                    if (window.TutorTabs && window.TutorTabs.resumeWindow) {
                        window.TutorTabs.resumeWindow(windowData, fullRounds);
                        var ask = document.querySelector(".ask-panel");
                        if (ask && ask.scrollIntoView) ask.scrollIntoView({ behavior: "smooth", block: "start" });
                    } else if (window.ProgrammingResumeWindow) {
                        window.ProgrammingResumeWindow(windowData, fullRounds);
                        var ask2 = document.querySelector(".ask-panel, .composer");
                        if (ask2 && ask2.scrollIntoView) ask2.scrollIntoView({ behavior: "smooth", block: "start" });
                    }
                });
            });
            var del = card.querySelector(".month-history-delete");
            if (del) del.addEventListener("click", function () {
                if (!window.confirm("删除这个对话？")) return;
                var deleteJob = window.ConversationStore && window.ConversationStore.remoteActionStrict
                    ? window.ConversationStore.remoteActionStrict({ action: "delete_window", window_id: item.id })
                    : (window.ConversationStore && window.ConversationStore.remoteAction
                        ? window.ConversationStore.remoteAction({ action: "delete_window", window_id: item.id })
                        : callConversationApi({ action: "delete_window", window_id: item.id }));
                deleteJob.then(function () {
                    // 云端成功后才删本地，避免界面变少、刷新又回来。
                    markDeletedWindow(item.id);
                    if (window.TutorTabs && window.TutorTabs.removeConversation) {
                        window.TutorTabs.removeConversation(item.id);
                    }
                    if (window.ConversationStore) {
                        window.ConversationStore.clearConversation(item.id, subject);
                    }
                    refreshNow();
                }).catch(function (error) {
                    window.alert("云端删除失败：" + (error && error.message ? error.message : error));
                    refreshNow();
                });
            });
            var delRound = card.querySelector(".month-history-delete-round");
            if (delRound) delRound.addEventListener("click", function () {
                var index = roundSelect ? Number(roundSelect.value) : Math.max(0, Number(item.rounds || 1) - 1);
                if (!window.confirm("删除第 " + (index + 1) + " 轮？")) return;
                deleteRoundWithFallback(item, index).then(function (ok) {
                    if (!ok) {
                        window.alert("云端删除本轮失败，本地未删除，请稍后重试。");
                        refreshNow();
                        return;
                    }
                    markDeletedRound(item.id, index);
                    if (window.TutorTabs && window.TutorTabs.removeRound) {
                        window.TutorTabs.removeRound(item.id, index);
                    }
                    if (window.ConversationStore) {
                        window.ConversationStore.removeRound(item.id, index, subject);
                    }
                    refreshNow();
                }).catch(function (error) {
                    window.alert("云端删除本轮失败：" + (error && error.message ? error.message : error));
                    refreshNow();
                });
            });
            list.appendChild(card);
            if (window.TutorRenderMath) window.TutorRenderMath(card);
        });
        list.style.display = "";
    }

    function loadChunk(item) {
        if (state.v2Mode) {
            return fetchJson("../历史记录/v2/conversations/" + encodeURIComponent(item.id) + ".json?v=" + Date.now(), 4000)
                .then(function (data) {
                    var conversation = data && data.conversation ? data.conversation : data;
                    var messages = Array.isArray(conversation.messages) ? conversation.messages : [];
                    if (!messages.length && Array.isArray(conversation.rounds)) {
                        conversation.rounds.forEach(function (round) {
                            messages.push({ role: "user", content: round.question || "" });
                            messages.push({
                                role: "assistant",
                                content: round.answer || "",
                                html: round.answer_html || "",
                                time: round.time || "",
                                usage: round.usage || null,
                                mode: round.mode || "",
                                topic: round.topic || ""
                            });
                        });
                    }
                    return { windows: { [item.id]: Object.assign({}, conversation, { messages: messages }) } };
                });
        }
        if (state.remoteMode && state.remoteWindows[item.id]) {
            return Promise.resolve({ windows: { [item.id]: state.remoteWindows[item.id] } });
        }
        if (state.chunks[item.chunk]) return Promise.resolve(state.chunks[item.chunk]);
        return fetchJson(base(subject + "/" + state.month + "/" + item.chunk))
            .then(function (data) {
                state.chunks[item.chunk] = data;
                return data;
            });
    }

    function toggleDetail(card, item, force) {
        var detail = card.querySelector(".month-history-detail");
        if (!force && !detail.hidden) {
            detail.hidden = true;
            return;
        }
        detail.hidden = false;
        detail.innerHTML = '<p class="month-history-loading">正在读取回答...</p>';
        loadChunk(item).then(function (data) {
            var windowData = (data.windows || {})[item.id];
            if (!windowData) {
                detail.innerHTML = '<p class="month-history-error">详情不存在。</p>';
                return;
            }
            var messages = windowData.messages || [];
            var select = card.querySelector(".month-history-round-select");
            var selected = select ? Math.max(0, Number(select.value) || 0) : 0;
            var start = selected * 2;
            var user = messages[start] || {};
            var assistant = messages[start + 1] || {};
            detail.innerHTML = '<section class="month-history-round">' +
                '<div class="month-history-question"><b>问</b>' + questionHtml(user.content || "") + "</div>" +
                '<div class="month-history-answer"><b>答</b>' + answerHtml(assistant.content || "") + "</div>" +
                "</section>";
            if (window.TutorRenderMath) window.TutorRenderMath(detail);
        }).catch(function (error) {
            detail.innerHTML = '<p class="month-history-error">回答读取失败：' + escapeHtml(error.message) + "</p>";
        });
    }

    function loadMonth(month) {
        if (!month) return;
        if (state.remoteMode && state.remoteSummaries.length) {
            loadRemoteMonth(month);
            return;
        }
        state.month = month;
        state.monthIndex = null;
        state.chunks = {};
        list.innerHTML = '<p class="month-history-loading">正在读取 ' + escapeHtml(month) + " 索引...</p>";
        list.style.display = "";
        fetchJson(base(subject + "/" + month + "/index.json"))
            .then(function (data) {
                state.monthIndex = data;
                renderLanguageOptions();
                renderTopicOptions();
                renderSummaries();
            })
            .catch(function (error) {
                renderEmpty("月份索引读取失败：" + error.message);
            });
    }

    function callConversationApi(payload) {
        if (cloudMode() && window.ConversationStore && window.ConversationStore.remoteAction) {
            return window.ConversationStore.remoteAction(payload);
        }
        var port = subject === "math" ? 8768
            : (subject === "code" ? 8769
            : (subject === "politics" ? 8770
            : (subject === "it" ? 8771 : 8767)));
        var url = location.protocol + "//" + (location.hostname || "127.0.0.1") + ":" + port + "/api/conversations";
        return fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(Object.assign({ subject: subject }, payload))
        }).then(function (response) {
            if (!response.ok) throw new Error("HTTP " + response.status);
            return response.json();
        }).catch(function (error) {
            window.alert("操作失败：" + error.message);
        });
    }

    function deleteRoundWithFallback(item, round) {
        var action = window.ConversationStore && window.ConversationStore.remoteActionStrict
            ? window.ConversationStore.remoteActionStrict
            : (window.ConversationStore && window.ConversationStore.remoteAction);
        if (window.ConversationStore &&
            window.ConversationStore.remoteDocument &&
            action) {
            return window.ConversationStore.remoteDocument().then(function (document) {
                var windowData = document && document.windows && document.windows[item.id];
                if (!windowData || !Array.isArray(windowData.messages)) {
                    return false;
                }
                // 页面显示按去重后的轮次；删除也必须用同一套 canonical 消息，不能拿原始重复下标删。
                var messages = dedupeMessagePairs(windowData.messages);
                var start = Math.max(0, Number(round) || 0) * 2;
                if (start + 1 >= messages.length) return false;
                messages = messages.slice(0, start).concat(messages.slice(start + 2));
                if (!messages.length) {
                    return action({
                        action: "delete_window",
                        window_id: item.id
                    }).then(function () { return true; });
                }
                return action({
                    action: "upsert",
                    window_id: item.id,
                    title: windowData.title || item.title || "历史对话",
                    mode: windowData.mode || item.mode || "",
                    topic: windowData.topic || item.topic || "",
                    language: windowData.language || item.language || "",
                    language_name: windowData.language_name || item.language_name || "",
                    messages: messages
                }).then(function () { return true; });
            });
        }
        return callConversationApi({ action: "remove_round", window_id: item.id, round: round });
    }

    function refreshNow() {
        if (list) init();
    }

    function v2IndexToItems(index) {
        var entries = index && index.subjects && Array.isArray(index.subjects[subject])
            ? index.subjects[subject] : [];
        return entries.map(function (entry) {
            var rounds = Array.isArray(entry.rounds) ? entry.rounds : [];
            return {
                id: entry.conversation_id,
                subject: subject,
                language: entry.language || "",
                language_name: entry.language_name || "",
                mode: entry.mode || "",
                topic: entry.topic || "",
                title: entry.title || (rounds[0] && rounds[0].question) || "历史对话",
                created_at: entry.created_at || "",
                updated_at: entry.updated_at || entry.created_at || "",
                rounds: Number(entry.round_count || rounds.length || 0),
                questions: rounds.map(function (round) { return round.question || ""; }),
                round_tokens: [],
                round_cost_texts: [],
                tokens: 0,
                cost_text: ""
            };
        }).filter(function (item) { return item.id && item.rounds > 0; });
    }

    function initV2() {
        return fetchJson("../历史记录/v2/index.json?v=" + Date.now(), 2500).then(function (index) {
            var items = v2IndexToItems(index);
            if (!items.length) return false;
            state.remoteMode = true;
            state.v2Mode = true;
            state.remoteWindows = {};
            state.monthIndex = { windows: items };
            state.chunks = {};
            var months = {};
            items.forEach(function (item) {
                var month = String(item.updated_at || item.created_at || "").slice(0, 7);
                if (month) months[month] = true;
            });
            state.months = Object.keys(months).sort().reverse().map(function (month) {
                return { month: month };
            });
            state.month = state.months.length ? state.months[0].month : "";
            renderMonths();
            renderSummaries();
            return true;
        }).catch(function () { return false; });
    }

    function init() {
        insertToolbar();
        list.innerHTML = '<p class="month-history-loading">正在读取历史索引...</p>';
        list.style.display = "";
        initV2().then(function (loaded) {
            if (loaded) {
                // index 先出首屏；随后用 Worker 的最新数据校准，保证新问答/删除立刻可见。
                if (cloudMode()) loadRemoteHistory(false);
                return;
            }
            if (cloudMode()) {
                var cached = readCloudCache();
                if (cached) applyRemoteDocument(cached);
                loadRemoteHistory(true).then(function (ok) {
                    if (!ok) initStatic();
                });
                return;
            }
            initStatic();
        });
    }

    function initStatic() {
        state.remoteMode = false;
        state.v2Mode = false;
        state.remoteWindows = {};
        state.remoteSummaries = [];
        list.innerHTML = '<p class="month-history-loading">正在读取月份索引...</p>';
        list.style.display = "";
        fetchJson(base(subject + "/index.json")).then(function (data) {
            state.months = (data.months || []).slice().sort(function (a, b) {
                return String(b.month).localeCompare(String(a.month));
            });
            if (!state.months.length) {
                renderEmpty("还没有历史记录。");
                return;
            }
            var now = new Date();
            var current = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0");
            state.month = state.months.some(function (item) { return item.month === current; })
                ? current : state.months[0].month;
            renderMonths();
            loadMonth(state.month);
        }).catch(function (error) {
            renderEmpty("月份目录读取失败：" + error.message);
        });
    }

    var refreshTimer = null;
    window.addEventListener("tutor-history-updated", function (event) {
        var updatedSubject = event && event.detail && event.detail.subject;
        if (updatedSubject && updatedSubject !== subject) return;
        if (!list) return;
        if (refreshTimer) clearTimeout(refreshTimer);
        refreshTimer = setTimeout(function () {
            refreshTimer = null;
            if (cloudMode()) {
                loadRemoteHistory(false).then(function (loaded) {
                    if (!loaded) initStatic();
                });
                return;
            }
            fetchJson(base(subject + "/index.json")).then(function (data) {
                state.months = (data.months || []).slice().sort(function (a, b) {
                    return String(b.month).localeCompare(String(a.month));
                });
                if (!state.months.length) {
                    renderEmpty("还没有历史记录。");
                    return;
                }
                var keep = state.month;
                state.month = state.months.some(function (item) { return item.month === keep; })
                    ? keep : state.months[0].month;
                renderMonths();
                loadMonth(state.month);
            }).catch(function () { /* 保留当前月份 */ });
        }, 350);
    });

    window.addEventListener("tutor-conversations-ready", function (event) {
        var readySubject = event && event.detail && event.detail.subject;
        if (readySubject && readySubject !== subject) return;
        if (cloudMode()) init();
    });

    window.MonthHistory = {
        setCategory: function (category, topic) {
            state.category = category || "all";
            if (topic !== undefined) state.topic = topic || "all";
            var cats = document.getElementById("month-history-categories");
            if (cats) {
                Array.prototype.forEach.call(cats.querySelectorAll("[data-category]"), function (button) {
                    button.classList.toggle("is-active", button.getAttribute("data-category") === state.category);
                });
            }
            var topicSel = document.getElementById("month-history-topic-select");
            if (topicSel && topic !== undefined) topicSel.value = state.topic;
            if (state.monthIndex) renderSummaries();
        },
        refresh: refreshNow
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})();
