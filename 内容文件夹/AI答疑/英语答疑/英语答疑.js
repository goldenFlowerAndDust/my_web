(function () {
    "use strict";

    // 8769 只负责 AI 页面；旧英语静态页继续由 8767 提供，保留原有 localStorage 和 API 来源。
    if (window.location.port === "8769") {
        document.querySelectorAll('a[href^="../../专升本备考/"], a[href^="../../自建本地网站/"]').forEach(function (link) {
            link.href = "http://127.0.0.1:8767/" + link.getAttribute("href").replace(/^\.\.\/\.\.\//, "");
        });
    }

    var CONNECTION_KEY = "english-tutor-connection-v1";
    var REMEMBER_KEY = "english-tutor-connection-remember";
    var TEST_BASE = window.__TUTOR_API_BASE__ || "";
    var isGitHubPages = /\.github\.io$/i.test(window.location.hostname);
    var isRemotePage = isGitHubPages || (
        window.location.protocol === "https:" &&
        !/^(localhost|127\.0\.0\.1|\[::1\])$/i.test(window.location.hostname)
    );

    var MODES = {
        "单词解释": {
            placeholder: "输入一个英文单词，例如 account、contribute、affect…",
            hint: "解释词义、搭配、例句、易混词和记忆方法。",
            examples: [
                "解释 account 的核心词义、常见搭配和易混词。",
                "辨析 affect 和 effect，并各给一个例句。",
                "说明 contribute 的用法和常见搭配。"
            ]
        },
        "作文": {
            placeholder: "输入作文题目或题材，例如：大学生是否应该做兼职？写 120 词…",
            hint: "会给出审题、反例、问题诊断、修改和范文。",
            examples: [
                "题目：大学生是否应该做兼职？写 120 词，并给出反例和修改。",
                "题目：Should students use AI in learning? 写 120 词，给出反例和范文。",
                "题目：My View on Online Learning，写 120 词，并指出常见失分点。"
            ]
        },
        "句子分析": {
            placeholder: "粘贴一个英文句子，例如：What matters is not how fast you read but how much you understand.",
            hint: "拆主干、修饰、从句，给翻译和可迁移仿写。",
            examples: [
                "分析：What matters is not how fast you read but how much you understand.",
                "分析：The book that you lent me last week is worth reading twice.",
                "分析：Only when we face difficulties can we grow."
            ]
        },
        "语法": {
            placeholder: "问一个语法规则，例如：虚拟语气、时态、从句、非谓语…",
            hint: "先给结论，再讲规则、结构和易错点。",
            examples: [
                "虚拟语气在 if 条件句中的用法，配例句。",
                "一般现在时和现在完成时怎么区分？",
                "定语从句 that 和 which 的用法区别。"
            ]
        },
        "其他": {
            placeholder: "问一个英语用法、翻译或备考问题…",
            hint: "先结论，再规则、例子和常见错误。",
            examples: [
                "专升本作文开头有哪些自然、不模板化的写法？",
                "说明 affect 和 effect 的用法区别。",
                "翻译：越努力，越幸运。"
            ]
        }
    };

    var questionEl = document.getElementById("question");
    var askBtn = document.getElementById("ask-btn");
    var charCount = document.getElementById("char-count");
    var inputHint = document.getElementById("input-hint");
    var examplesEl = document.getElementById("examples");
    var modeTabs = Array.prototype.slice.call(document.querySelectorAll(".mode-tab"));
    var serviceBadge = document.getElementById("service-badge");
    var offlineNotice = document.getElementById("offline-notice");
    var offlineTitle = document.getElementById("offline-title");
    var offlineText = document.getElementById("offline-text");
    var answerEmpty = document.getElementById("answer-empty");
    var answerLoading = document.getElementById("answer-loading");
    var answerError = document.getElementById("answer-error");
    var answerContent = document.getElementById("answer-content");
    var answerMode = document.getElementById("answer-mode");
    var answerTime = document.getElementById("answer-time");
    var answerMeta = document.getElementById("answer-meta");
    var copyBtn = document.getElementById("copy-btn");
    var historyTabs = Array.prototype.slice.call(document.querySelectorAll(".history-tab"));
    var historyList = document.getElementById("history-list");
    var historyEmpty = document.getElementById("history-empty");
    var historyCount = document.getElementById("history-count");
    var historyRefresh = document.getElementById("history-refresh");
    var historyExport = document.getElementById("history-export");
    var historyNote = document.getElementById("history-note");
    var toastEl = document.getElementById("toast");
    var connectionBtn = document.getElementById("connection-btn");
    var connectionDialog = document.getElementById("connection-dialog");
    var connectionForm = document.getElementById("connection-form");
    var connectionClose = document.getElementById("connection-close");
    var connectionMode = document.getElementById("connection-mode");
    var cloudFields = document.getElementById("cloud-fields");
    var cloudProvider = document.getElementById("cloud-provider");
    var cloudUrl = document.getElementById("cloud-url");
    var cloudToken = document.getElementById("cloud-token");
    var connectionNote = document.getElementById("connection-note");
    var connectionTest = document.getElementById("connection-test");
    var connectionRemember = document.getElementById("connection-remember");
    var connectionRememberHint = document.getElementById("connection-remember-hint");
    var rememberConnection = false;
    try {
        rememberConnection = localStorage.getItem(REMEMBER_KEY) === "true";
        if (!rememberConnection) localStorage.removeItem(CONNECTION_KEY);
    } catch (error) { /* ignore */ }

    var currentMode = "单词解释";
    var currentAnswer = "";
    var historyCategory = "all";
    var historyEntries = [];
    var busy = false;
    var toastTimer = null;
    var serviceOnline = false;

    function normalizeBase(value) {
        return String(value || "").trim().replace(/\/+$/, "");
    }

    function emptyProfiles() {
        return {
            cloudflare: { url: "", token: "" },
            domestic: { url: "", token: "" }
        };
    }

    function normalizeProfile(value) {
        return {
            url: normalizeBase(value && value.url),
            token: String((value && value.token) || "").trim()
        };
    }

    function normalizeConnection(value) {
        var mode = value && value.mode === "cloud" ? "cloud" : "local";
        var provider = value && value.provider === "domestic" ? "domestic" : "cloudflare";
        var profiles = emptyProfiles();
        if (value && value.profiles && typeof value.profiles === "object") {
            profiles.cloudflare = normalizeProfile(value.profiles.cloudflare);
            profiles.domestic = normalizeProfile(value.profiles.domestic);
        } else if (value && (value.cloudUrl || value.token)) {
            // 兼容旧版单线路配置。
            profiles.cloudflare = normalizeProfile({
                url: value.cloudUrl,
                token: value.token
            });
        }
        return { mode: mode, provider: provider, profiles: profiles };
    }

    function defaultConnection() {
        return {
            mode: isRemotePage ? "cloud" : "local",
            provider: "cloudflare",
            profiles: emptyProfiles()
        };
    }

    function loadConnection() {
        try {
            var store = rememberConnection ? localStorage : sessionStorage;
            var raw = store.getItem(CONNECTION_KEY);
            if (raw) {
                var parsed = JSON.parse(raw);
                if (parsed && (parsed.mode === "local" || parsed.mode === "cloud")) {
                    return normalizeConnection(parsed);
                }
            }
        } catch (error) {
            // 浏览器可能禁用存储。
        }
        return defaultConnection();
    }

    function saveConnection(value) {
        try {
            var target = rememberConnection ? localStorage : sessionStorage;
            var other = rememberConnection ? sessionStorage : localStorage;
            target.setItem(CONNECTION_KEY, JSON.stringify(value));
            other.removeItem(CONNECTION_KEY);
        } catch (error) {
            showToast("浏览器禁止了本地存储，设置只在本次页面有效。", true);
        }
    }

    function updateRememberHint() {
        if (!connectionRememberHint) return;
        connectionRememberHint.textContent = rememberConnection
            ? "已开启：地址和口令保存在这台浏览器，下次打开自动填入。共用电脑请勿开启。"
            : "默认关闭：地址和口令只在当前标签页有效，关闭页面后失效。";
    }

    var connection = loadConnection();
    if (window.__TUTOR_CONNECTION__) {
        connection = normalizeConnection(window.__TUTOR_CONNECTION__);
    }
    var dialogProfiles = emptyProfiles();
    var dialogProvider = connection.provider;
    if (connectionRemember) connectionRemember.checked = rememberConnection;
    updateRememberHint();

    function activeProfile() {
        return connection.profiles[connection.provider] || { url: "", token: "" };
    }

    function providerLabel() {
        return connection.provider === "domestic" ? "国内 SCF" : "Cloudflare";
    }

    function localBase() {
        if (TEST_BASE) return normalizeBase(TEST_BASE);
        if (window.location.protocol === "http:" && window.location.port === "8767") return "";
        return "http://127.0.0.1:8767";
    }

    function currentBase() {
        return connection.mode === "cloud"
            ? normalizeBase(activeProfile().url)
            : localBase();
    }

    function apiUrl(path) {
        var base = currentBase();
        return base ? base + path : path;
    }

    function isSecureCloudUrl(value) {
        return /^https:\/\//i.test(value) ||
            /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(value);
    }

    function cloudConfigured() {
        var profile = activeProfile();
        return connection.mode === "cloud" &&
            isSecureCloudUrl(profile.url) &&
            profile.token.length > 0;
    }

    function connectionReady() {
        return connection.mode === "local" || cloudConfigured();
    }

    function requestHeaders(withJson) {
        var headers = {};
        if (withJson) headers["Content-Type"] = "application/json";
        if (connection.mode === "cloud" && activeProfile().token) {
            headers["X-Tutor-Token"] = activeProfile().token;
        }
        return headers;
    }

    function escapeHtml(value) {
        return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
            return {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            }[ch];
        });
    }

    function inline(value) {
        return value
            .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
            .replace(/`([^`]+)`/g, "<code>$1</code>")
            .replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
    }

    function renderMarkdown(markdown) {
        var lines = String(markdown).replace(/\r\n/g, "\n").split("\n");
        var html = [];
        var inCode = false;
        var listType = "";
        var paragraph = [];

        function closeList() {
            if (listType) {
                html.push("</" + listType + ">");
                listType = "";
            }
        }

        function flushParagraph() {
            if (paragraph.length) {
                html.push("<p>" + paragraph.join("<br>") + "</p>");
                paragraph = [];
            }
        }

        lines.forEach(function (line) {
            var trimmed = line.trim();

            if (inCode) {
                if (trimmed.indexOf("```") === 0) {
                    html.push("</code></pre>");
                    inCode = false;
                } else {
                    html.push(escapeHtml(line));
                }
                return;
            }

            if (trimmed.indexOf("```") === 0) {
                flushParagraph();
                closeList();
                html.push("<pre><code>");
                inCode = true;
                return;
            }

            if (!trimmed) {
                flushParagraph();
                closeList();
                return;
            }

            if (/^---+$/.test(trimmed)) {
                flushParagraph();
                closeList();
                html.push("<hr>");
                return;
            }

            var heading = trimmed.match(/^(#{1,4})\s+(.*)$/);
            if (heading) {
                flushParagraph();
                closeList();
                var level = heading[1].length <= 2 ? 2 : heading[1].length;
                html.push("<h" + level + ">" + inline(escapeHtml(heading[2])) + "</h" + level + ">");
                return;
            }

            if (/^>\s?/.test(trimmed)) {
                flushParagraph();
                closeList();
                html.push("<blockquote>" + inline(escapeHtml(trimmed.replace(/^>\s?/, ""))) + "</blockquote>");
                return;
            }

            var bullet = trimmed.match(/^[-*]\s+(.*)$/);
            if (bullet) {
                flushParagraph();
                if (listType !== "ul") {
                    closeList();
                    html.push("<ul>");
                    listType = "ul";
                }
                html.push("<li>" + inline(escapeHtml(bullet[1])) + "</li>");
                return;
            }

            var numbered = trimmed.match(/^\d+[.)]\s+(.*)$/);
            if (numbered) {
                flushParagraph();
                if (listType !== "ol") {
                    closeList();
                    html.push("<ol>");
                    listType = "ol";
                }
                html.push("<li>" + inline(escapeHtml(numbered[1])) + "</li>");
                return;
            }

            closeList();
            paragraph.push(inline(escapeHtml(trimmed)));
        });

        flushParagraph();
        closeList();
        if (inCode) {
            html.push("</code></pre>");
        }
        return html.join("\n");
    }

    function updateCharCount() {
        var len = questionEl.value.length;
        charCount.textContent = len + " / 2000";
        charCount.style.color = len >= 2000 ? "var(--red)" : "";
    }

    function renderExamples() {
        var config = MODES[currentMode];
        inputHint.textContent = config.hint;
        questionEl.placeholder = config.placeholder;
        examplesEl.innerHTML = "";
        config.examples.forEach(function (example) {
            var button = document.createElement("button");
            button.type = "button";
            button.className = "example-chip";
            button.textContent = example;
            button.title = example;
            button.addEventListener("click", function () {
                questionEl.value = example;
                updateCharCount();
                questionEl.focus();
            });
            examplesEl.appendChild(button);
        });
    }

    function setMode(mode) {
        if (!MODES[mode]) return;
        currentMode = mode;
        modeTabs.forEach(function (tab) {
            var active = tab.dataset.mode === mode;
            tab.classList.toggle("is-active", active);
            tab.setAttribute("aria-selected", active ? "true" : "false");
        });
        renderExamples();
        answerMode.textContent = mode;
    }

    function showToast(message, error) {
        if (toastTimer) clearTimeout(toastTimer);
        toastEl.textContent = message;
        toastEl.className = "toast is-visible" + (error ? " is-error" : "");
        toastTimer = setTimeout(function () {
            toastEl.className = "toast";
        }, 3000);
    }

    function setBusy(value) {
        busy = value;
        askBtn.disabled = value;
        var label = askBtn.querySelector(".btn-label");
        if (label) label.textContent = value ? "老师思考中…" : "请教老师";
    }

    function setService(reachable, text, kind) {
        serviceOnline = reachable;
        serviceBadge.textContent = text;
        serviceBadge.className = "service-badge " + (kind || (reachable ? "is-on" : "is-off"));
        offlineNotice.hidden = reachable;
    }

    function showOffline(kind) {
        if (kind === "cloud-config") {
            offlineTitle.textContent = "云端还没有配置。";
            offlineText.innerHTML = "点“连接设置”，填 Worker 地址和访问口令。GitHub Pages 只能通过云端 Worker 调用 AI；本地 8767 在线上不可用。";
        } else if (kind === "cloud-error") {
            offlineTitle.textContent = "云端连接失败。";
            offlineText.innerHTML = "检查 Worker 地址是否完整、Worker 是否已部署、网络是否正常；然后到“连接设置”里重新保存。";
        } else {
            offlineTitle.textContent = "本地服务没有连接。";
            offlineText.innerHTML = "先双击项目根目录的 <code>启动词素服务.bat</code>，再刷新本页。也可以点“连接设置”切到云端 Worker。";
        }
    }

    function updateHistoryNote() {
        if (connection.mode === "cloud") {
            historyNote.innerHTML = "日志存放：Cloudflare Worker 的 <code>TUTOR_KV</code>，按分类保存；旧记录合并自 GitHub 的 <code>答疑历史.json</code>。访问口令只保存在当前浏览器 localStorage。";
        } else {
            historyNote.innerHTML = "日志位置：<code>词素工具/英语问答日志/*.jsonl</code>；旧记录同时合并 GitHub 的 <code>答疑历史.json</code>。原始 JSONL 不上传，归档 JSON 会上传。";
        }
    }

    function fetchWithTimeout(url, options, timeoutMs) {
        var controller = new AbortController();
        var timer = setTimeout(function () { controller.abort(); }, timeoutMs);
        options = options || {};
        options.signal = controller.signal;
        return fetch(url, options).finally(function () {
            clearTimeout(timer);
        });
    }

    async function checkService() {
        if (connection.mode === "cloud" && !cloudConfigured()) {
            showOffline("cloud-config");
            setService(false, providerLabel() + " 未配置", "is-warn");
            return;
        }

        try {
            var resp = await fetchWithTimeout(apiUrl("/api/health"), { cache: "no-store" }, 8000);
            var data = await resp.json();
            if (!resp.ok || !data.ok) throw new Error("健康检查失败");

            if (connection.mode === "cloud") {
                if (data.has_key === false) {
                    setService(true, providerLabel() + " 已连接 · 缺少 Key", "is-warn");
                    return;
                }
                if (data.kv_bound === false) {
                    setService(true, providerLabel() + " 已连接 · KV 未绑定", "is-warn");
                    return;
                }
                setService(true, providerLabel() + " 已连接 · " + (data.model || "deepseek-chat"), "is-on");
                return;
            }

            if (data.api_key === false) {
                setService(true, "本地已连接 · 缺少 API Key", "is-warn");
                return;
            }
            setService(true, "本地已连接 · " + (data.model || "deepseek-chat"), "is-on");
        } catch (error) {
            if (connection.mode === "cloud") {
                showOffline("cloud-error");
                setService(false, providerLabel() + " 未连接", "is-off");
            } else {
                showOffline("local");
                setService(false, "本地服务未连接", "is-off");
            }
        }
    }

    function showAnswerState(state) {
        answerEmpty.hidden = state !== "empty";
        answerLoading.hidden = state !== "loading";
        answerError.hidden = state !== "error";
        answerContent.hidden = state !== "content";
    }

    function errorMarkup(message) {
        var text = String(message || "未知错误");
        var hint = "";
        if (/401|口令/i.test(text)) {
            hint = "<br>点页面顶部的“连接设置”，检查访问口令是否和 Worker 的 <code>TUTOR_ACCESS_TOKEN</code> 一致。";
        } else if (/404|未知接口/i.test(text)) {
            hint = connection.mode === "cloud"
                ? "<br>Worker 路由可能不完整，确认 Worker 已部署最新代码。"
                : "<br>当前 8767 服务可能还是旧版本。关闭服务窗口，重新双击 <code>启动词素服务.bat</code> 后再试。";
        } else if (/Failed to fetch|NetworkError|无法连接/i.test(text)) {
            hint = connection.mode === "cloud"
                ? "<br>检查 Worker 地址、Cloudflare 部署和网络；也可以点“连接设置”测试连接。"
                : "<br>请先双击项目根目录的 <code>启动词素服务.bat</code>，再重试。";
        } else if (/429|太快/i.test(text)) {
            hint = "<br>云端已限流，请等一分钟再问。";
        }
        return "<strong>没有拿到回答</strong>" + escapeHtml(text) + hint;
    }

    function extractTargetWord(question) {
        var text = String(question || "").trim();
        var match = text.match(/^([A-Za-z][A-Za-z'-]{1,40})$/);
        if (match) return match[1].toLowerCase();
        match = text.match(/(?:解释|单词|词汇|查|分析|说说|讲讲|meaning\s+of|definition\s+of)\s*[“"'']?([A-Za-z][A-Za-z'-]{1,40})/i);
        if (match) return match[1].toLowerCase();
        match = text.match(/^([A-Za-z][A-Za-z'-]{1,40})\b/);
        if (match) {
            var stop = {
                what: 1, how: 1, why: 1, when: 1, where: 1, which: 1, who: 1,
                is: 1, are: 1, am: 1, do: 1, does: 1, did: 1, can: 1, could: 1,
                the: 1, a: 1, an: 1, please: 1, explain: 1, meaning: 1,
                definition: 1, translate: 1, difference: 1, between: 1
            };
            if (!stop[match[1].toLowerCase()]) return match[1].toLowerCase();
        }
        return "";
    }

    async function queueWordAfterAnswer(question, mode) {
        if (mode !== "单词解释") return "";
        var word = extractTargetWord(question);
        if (!word) return "";

        if (connection.mode === "local") {
            try {
                var resp = await fetchWithTimeout(apiUrl("/api/archive"), {
                    method: "POST",
                    headers: requestHeaders(true),
                    body: JSON.stringify({ word: word, hint: "来自英语答疑" })
                }, 90000);
                var data = await resp.json().catch(function () { return null; });
                if (!resp.ok || !data || !data.ok) {
                    throw new Error((data && data.error) || ("HTTP " + resp.status));
                }
                return data.exists
                    ? word + " 已在本地词库"
                    : word + " 已加入本地词库，明天额外新增";
            } catch (error) {
                return word + " 自动收录失败：" + (error.message || "未知错误");
            }
        }

        try {
            var cloudResp = await fetchWithTimeout(apiUrl("/api/pending-word"), {
                method: "POST",
                headers: requestHeaders(true),
                body: JSON.stringify({ word: word, question: question })
            }, 15000);
            var cloudData = await cloudResp.json().catch(function () { return null; });
            if (!cloudResp.ok || !cloudData || !cloudData.ok) {
                throw new Error((cloudData && cloudData.error) || ("HTTP " + cloudResp.status));
            }
            return cloudData.already_pending
                ? word + " 已在云端待归档"
                : word + " 已加入云端待归档";
        } catch (error) {
            return word + " 加入云端待归档失败：" + (error.message || "未知错误");
        }
    }

    async function exportPendingWords() {
        if (connection.mode !== "cloud") {
            showToast("待归档单词只存在于云端模式。本地答疑会直接写入词库。", true);
            return;
        }
        if (!cloudConfigured()) {
            showToast("先配置云端 Worker 地址和访问口令。", true);
            openConnectionDialog();
            return;
        }

        pendingExport.disabled = true;
        showToast("正在读取云端待归档单词…");
        try {
            var resp = await fetchWithTimeout(apiUrl("/api/pending-words"), {
                cache: "no-store",
                headers: requestHeaders(false)
            }, 15000);
            var data = await resp.json().catch(function () { return null; });
            if (!resp.ok || !data || !data.ok) {
                throw new Error((data && data.error) || ("HTTP " + resp.status));
            }
            var entries = Array.isArray(data.entries) ? data.entries : [];
            if (!entries.length) {
                showToast("云端没有待归档单词。", true);
                return;
            }

            var now = new Date();
            var stamp = now.getFullYear() + "-" +
                String(now.getMonth() + 1).padStart(2, "0") + "-" +
                String(now.getDate()).padStart(2, "0") + "-" +
                String(now.getHours()).padStart(2, "0") +
                String(now.getMinutes()).padStart(2, "0");
            var payload = {
                exported_at: now.toISOString(),
                source: "cloudflare-kv",
                count: entries.length,
                entries: entries
            };
            var blob = new Blob([JSON.stringify(payload, null, 2)], {
                type: "application/json;charset=utf-8"
            });
            var objectUrl = URL.createObjectURL(blob);
            var link = document.createElement("a");
            link.href = objectUrl;
            link.download = "英语答疑待归档单词-" + stamp + ".json";
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(function () { URL.revokeObjectURL(objectUrl); }, 1000);
            showToast("已导出 " + entries.length + " 个待归档单词。");
        } catch (error) {
            showToast("导出待归档单词失败：" + (error.message || "未知错误"), true);
        } finally {
            pendingExport.disabled = false;
        }
    }

    async function submitQuestion() {
        if (busy) return;
        if (window.TutorTabs && !window.TutorTabs.canAsk()) {
            showToast("本对话已达到 " + window.TutorTabs.maxRounds + " 轮上限，请点击 + 新建对话。", true);
            return;
        }
        if (!connectionReady()) {
            showToast("先配置云端 Worker 地址和访问口令。", true);
            openConnectionDialog();
            return;
        }

        var question = questionEl.value.trim();
        if (!question) {
            showToast("先输入一个问题。", true);
            questionEl.focus();
            return;
        }
        if (question.length > 2000) {
            showToast("问题太长了，请控制在 2000 字以内。", true);
            return;
        }
        var submittedMode = currentMode;

        setBusy(true);
        currentAnswer = "";
        copyBtn.disabled = true;
        answerMode.textContent = currentMode;
        answerTime.textContent = "—";
        answerMeta.textContent = connection.mode === "cloud"
            ? "云端老师正在回答，完成后会写入对应分类的 KV 日志。"
            : "本地老师正在回答，完成后会写入对应分类的日志。";
        showAnswerState("loading");

        try {
            var resp = await fetchWithTimeout(
                apiUrl("/api/tutor"),
                {
                    method: "POST",
                    headers: requestHeaders(true),
                    body: JSON.stringify({ mode: submittedMode, question: question })
                },
                125000
            );
            var data = await resp.json().catch(function () { return null; });
            if (!resp.ok || !data || !data.ok) {
                throw new Error((data && data.error) || ("HTTP " + resp.status));
            }

            currentAnswer = data.answer || "";
            answerContent.innerHTML = renderMarkdown(currentAnswer);
            answerContent.hidden = false;
            answerEmpty.hidden = true;
            answerLoading.hidden = true;
            answerError.hidden = true;
            answerMode.textContent = data.mode || submittedMode;
            answerTime.textContent = data.time || "";
            if (window.TutorTabs && window.TutorTabs.appendTurnTo) {
                window.TutorTabs.appendTurnTo(
                    window.TutorTabs.activeId(),
                    question,
                    data.answer || "",
                    window.TutorRenderAnswer ? window.TutorRenderAnswer(data.answer || "") : "",
                    data.mode || submittedMode,
                    data.time || "",
                    data.usage
                );
            }
            var logWhere = connection.mode === "cloud" ? "已写入云端 KV" : "已写入对应分类日志";
            answerMeta.textContent = data.logged
                ? logWhere + " · " + (data.model || "deepseek-chat")
                : "回答已生成，但日志写入失败：" + (data.warning || "请检查配置");
            copyBtn.disabled = !currentAnswer;
            showToast(data.logged ? "回答完成，已写入日志。" : "回答完成，但日志未写入。", !data.logged);
            if (window.innerWidth < 940) {
                document.querySelector(".answer-panel").scrollIntoView({ behavior: "smooth", block: "start" });
            }
            historyCategory = "all";
            if (window.MonthHistory && window.MonthHistory.setCategory) {
                window.MonthHistory.setCategory("all");
            }
            if (window.MonthHistory && window.MonthHistory.refresh) window.MonthHistory.refresh();
            // appendTurnTo 的云端 upsert 是异步的：等写入完成后再刷一次，不能只在回答瞬间刷。
            setTimeout(function () {
                if (window.MonthHistory && window.MonthHistory.refresh) window.MonthHistory.refresh();
            }, 1200);
            setTimeout(function () {
                if (window.MonthHistory && window.MonthHistory.refresh) window.MonthHistory.refresh();
            }, 3000);
            await loadHistory(historyCategory);
        } catch (error) {
            showAnswerState("error");
            answerError.innerHTML = errorMarkup(error && error.message ? error.message : error);
            answerMeta.textContent = "回答失败，未写入日志。";
            answerTime.textContent = "—";
            showToast("回答失败，请看右侧提示。", true);
        } finally {
            setBusy(false);
        }
    }

    async function copyAnswer() {
        if (!currentAnswer) return;
        try {
            await navigator.clipboard.writeText(currentAnswer);
            showToast("回答已复制。");
        } catch (error) {
            var area = document.createElement("textarea");
            area.value = currentAnswer;
            area.style.position = "fixed";
            area.style.opacity = "0";
            document.body.appendChild(area);
            area.select();
            try {
                document.execCommand("copy");
                showToast("回答已复制。");
            } catch (copyError) {
                showToast("复制失败，请手动选择文本。", true);
            }
            document.body.removeChild(area);
        }
    }

    function truncate(value, length) {
        var text = String(value || "").replace(/\s+/g, " ").trim();
        return text.length > length ? text.slice(0, length) + "…" : text;
    }

    function groupHistoryEntries(entries) {
        var groups = [];
        var map = {};
        entries.forEach(function (entry, index) {
            var key = entry && entry.conversation_id
                ? "c:" + String(entry.conversation_id)
                : "s:" + index;
            if (!map[key]) {
                map[key] = { key: key, items: [] };
                groups.push(map[key]);
            }
            map[key].items.push({ entry: entry, index: index });
        });
        groups.forEach(function (group) {
            group.items.sort(function (a, b) {
                return String(a.entry.time || "").localeCompare(String(b.entry.time || ""));
            });
        });
        groups.sort(function (a, b) {
            var at = a.items[a.items.length - 1].entry.time || "";
            var bt = b.items[b.items.length - 1].entry.time || "";
            return String(bt).localeCompare(String(at));
        });
        return groups;
    }

    function renderHistory() {
        if (window.ConversationStore &&
            (!window.ConversationStore.isLegacyImported("english") ||
             (!window.ConversationStore.entries("english").length &&
              !window.ConversationStore.isDeleted("english")))) {
            window.ConversationStore.importEntries(historyEntries, "english", true);
            var migrated = window.ConversationStore.entries("english").filter(function (entry) {
                return !historyCategory || historyCategory === "all" || entry.mode === historyCategory;
            });
            historyEntries = migrated;
        }
        historyList.innerHTML = "";
        if (!historyEntries.length) {
            historyEmpty.hidden = false;
            historyEmpty.textContent = "还没有记录。问第一个问题后，这里会自动出现。";
            historyCount.textContent = "0 条";
            return;
        }
        historyEmpty.hidden = true;
        var groups = groupHistoryEntries(historyEntries);
        historyCount.textContent = groups.length + " 个对话 · " + historyEntries.length + " 条回答";
        groups.forEach(function (group) {
            var first = group.items[0].entry;
            var latest = group.items[group.items.length - 1].entry;
            var card = document.createElement("div");
            card.className = "history-conversation";

            var head = document.createElement("div");
            head.className = "history-conversation-head";
            head.innerHTML = '<span class="history-conversation-title">' +
                escapeHtml(truncate(first.question || "（无原题）", 80)) + "</span>" +
                '<span class="history-conversation-count">共 ' + group.items.length + " 轮</span>";
            var del = document.createElement("button");
            del.type = "button";
            del.className = "history-conversation-delete";
            del.textContent = "删除";
            del.title = "删除这个对话";
            del.addEventListener("click", function (event) {
                event.stopPropagation();
                deleteConversation(first.conversation_id);
            });
            head.appendChild(del);
            card.appendChild(head);

            var select = document.createElement("select");
            select.className = "history-round-select";
            select.setAttribute("aria-label", "选择这个对话的轮次");
            group.items.forEach(function (row, roundIndex) {
                var option = document.createElement("option");
                option.value = String(row.index);
                option.textContent = "第" + (roundIndex + 1) + "轮 · " +
                    (row.entry.question || "（无问题）");
                select.appendChild(option);
            });
            select.value = String(group.items[group.items.length - 1].index);
            select.addEventListener("change", function () {
                loadHistoryEntry(Number(select.value));
            });

            var roundDelete = document.createElement("button");
            roundDelete.type = "button";
            roundDelete.className = "history-round-delete";
            roundDelete.textContent = "删除本轮";
            roundDelete.title = "删除当前选中的这一轮";
            roundDelete.addEventListener("click", function () {
                var entry = historyEntries[Number(select.value)];
                var round = entry && entry.round ? Number(entry.round) : (select.selectedIndex + 1);
                deleteRound(first.conversation_id, round);
            });

            var preview = document.createElement("button");
            preview.type = "button";
            preview.className = "history-conversation-preview";
            preview.textContent = truncate(String(latest.answer || "").replace(/[#*`>]/g, ""), 120);
            preview.addEventListener("click", function () {
                loadHistoryEntry(Number(select.value));
            });

            var resume = document.createElement("button");
            resume.type = "button";
            resume.className = "history-resume";
            resume.textContent = "继续提问";
            resume.title = "从这个对话快照继续提问";
            resume.addEventListener("click", function () {
                var entry = historyEntries[Number(select.value)];
                var round = entry && entry.round ? Number(entry.round) : (select.selectedIndex + 1);
                if (window.TutorTabs && window.TutorTabs.resumeConversation) {
                    if (window.TutorTabs.resumeConversation(first.conversation_id, round)) {
                        document.querySelector(".ask-panel").scrollIntoView({ behavior: "smooth", block: "start" });
                    }
                }
            });

            card.appendChild(select);
            card.appendChild(roundDelete);
            card.appendChild(preview);
            card.appendChild(resume);
            historyList.appendChild(card);
        });
    }

    function deleteRound(conversationId, roundNumber) {
        if (!conversationId || !roundNumber || !window.confirm("删除第 " + roundNumber + " 轮？删除后不可恢复。")) return;
        var removed = false;
        if (window.TutorTabs && window.TutorTabs.removeRound) {
            removed = window.TutorTabs.removeRound(conversationId, roundNumber - 1);
        }
        if (!removed && window.ConversationStore) {
            window.ConversationStore.removeRound(conversationId, roundNumber - 1, "english");
        }
        loadHistory(historyCategory);
    }

    function deleteConversation(conversationId) {
        if (!conversationId || !window.confirm("删除这个对话？删除后不可恢复。")) return;
        if (window.TutorTabs && window.TutorTabs.removeConversation) {
            window.TutorTabs.removeConversation(conversationId);
        }
        if (window.ConversationStore) window.ConversationStore.clearConversation(conversationId, "english");
        loadHistory(historyCategory);
    }

    function loadHistoryEntry(index) {
        var entry = historyEntries[index];
        if (!entry) return;
        answerMode.textContent = entry.mode || "其他";
        questionEl.value = entry.question || "";
        updateCharCount();
        currentAnswer = entry.answer || "";
        answerContent.innerHTML = renderMarkdown(currentAnswer);
        answerMode.textContent = entry.mode || "其他";
        answerTime.textContent = entry.time || "";
        answerMeta.textContent = connection.mode === "cloud"
            ? "来自云端历史 · KV"
            : "来自历史记录 · 已写入对应分类日志";
        copyBtn.disabled = !currentAnswer;
        if (window.renderTokenCost) window.renderTokenCost(document.getElementById("answer-token"), entry.usage);
        showAnswerState(currentAnswer ? "content" : "empty");
        document.querySelector(".answer-panel").scrollIntoView({ behavior: "smooth", block: "start" });
        showToast("已载入历史记录。");
    }

    async function exportHistory() {
        if (!connectionReady()) {
            showToast("先配置云端 Worker 地址和访问口令。", true);
            openConnectionDialog();
            return;
        }

        var categories = ["单词解释", "作文", "句子分析", "语法", "其他"];
        historyExport.disabled = true;
        showToast("正在导出记录…");
        try {
            var all = [];
            var cleanupTokens = [];
            var cleanupUrl = "";
            for (var i = 0; i < categories.length; i += 1) {
                var category = categories[i];
                var url = apiUrl("/api/tutor-log?category=" +
                    encodeURIComponent(category) + "&limit=50&export=1");
                var resp = await fetchWithTimeout(url, {
                    cache: "no-store",
                    headers: requestHeaders(false)
                }, 15000);
                var data = await resp.json().catch(function () { return null; });
                if (!resp.ok || !data || !data.ok) {
                    throw new Error((data && data.error) || ("HTTP " + resp.status));
                }
                if (Array.isArray(data.entries)) {
                    all = all.concat(data.entries);
                }
                if (data.cleanup_token) cleanupTokens.push(data.cleanup_token);
                if (data.cleanup_url) cleanupUrl = data.cleanup_url;
            }

            var seen = {};
            var entries = all.filter(function (entry) {
                var key = String(entry.time || "") + "|" +
                    String(entry.mode || "") + "|" +
                    String(entry.question || "");
                if (seen[key]) return false;
                seen[key] = true;
                return !!entry.answer;
            }).sort(function (a, b) {
                return String(b.time || "").localeCompare(String(a.time || ""));
            });

            if (!entries.length) {
                showToast("当前没有可导出的记录。", true);
                return;
            }

            var now = new Date();
            var stamp = now.getFullYear() + "-" +
                String(now.getMonth() + 1).padStart(2, "0") + "-" +
                String(now.getDate()).padStart(2, "0") + "-" +
                String(now.getHours()).padStart(2, "0") +
                String(now.getMinutes()).padStart(2, "0");
            var payload = {
                exported_at: now.toISOString(),
                source: connection.mode === "cloud" ? "cloudflare-kv" : "local-jsonl",
                cleanup_url: cleanupUrl,
                cleanup_tokens: cleanupTokens,
                count: entries.length,
                entries: entries
            };
            var blob = new Blob([JSON.stringify(payload, null, 2)], {
                type: "application/json;charset=utf-8"
            });
            var objectUrl = URL.createObjectURL(blob);
            var link = document.createElement("a");
            link.href = objectUrl;
            link.download = "英语答疑记录-" + stamp + ".json";
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(function () {
                URL.revokeObjectURL(objectUrl);
            }, 1000);
            showToast("已导出 " + entries.length + " 条记录；本地导入成功后会自动清理云端。");
        } catch (error) {
            showToast("导出失败：" + (error.message || "未知错误"), true);
        } finally {
            historyExport.disabled = false;
        }
    }

    var staticHistoryPromise = null;
    var staticHistoryCache = null;

    function staticHistoryKey(item) {
        return [
            String(item && (item.created_at || item.time) || ""),
            String(item && item.mode || ""),
            String(item && item.question || "")
        ].join("\u0001");
    }

    function mergeHistory(primary, archive, category) {
        var merged = {};
        (Array.isArray(primary) ? primary : []).concat(
            Array.isArray(archive) ? archive : []
        ).forEach(function (item) {
            if (!item || typeof item !== "object") return;
            if (category && category !== "all" && item.mode !== category) return;
            merged[staticHistoryKey(item)] = item;
        });
        return Object.keys(merged).map(function (key) { return merged[key]; }).sort(function (a, b) {
            return String(b.time || b.created_at || "").localeCompare(String(a.time || a.created_at || ""));
        });
    }

    function loadStaticHistory() {
        if (staticHistoryPromise) return staticHistoryPromise;
        var archiveRoot = "../历史归档";
        staticHistoryPromise = fetch(archiveRoot + "/manifest.json?v=" + Date.now(), { cache: "no-store" })
            .then(function (resp) {
                if (!resp.ok) throw new Error("manifest");
                return resp.json();
            })
            .then(function (manifest) {
                var files = [];
                var months = (manifest && manifest.months) || {};
                Object.keys(months).forEach(function (label) {
                    var subjects = (months[label] && months[label].subjects) || {};
                    var categories = subjects["英语"] || {};
                    Object.keys(categories).forEach(function (category) {
                        (categories[category] || []).forEach(function (part) {
                            if (part && part.file) files.push(part.file);
                        });
                    });
                });
                return Promise.all(files.map(function (file) {
                    return fetch(archiveRoot + "/" + encodeURI(file) + "?v=" + Date.now(), { cache: "no-store" })
                        .then(function (resp) { return resp.ok ? resp.json() : null; })
                        .then(function (data) { return data && Array.isArray(data.entries) ? data.entries : []; })
                        .catch(function () { return []; });
                }));
            })
            .then(function (chunks) {
                var merged = [];
                chunks.forEach(function (rows) { merged = merged.concat(rows); });
                if (merged.length) {
                    staticHistoryCache = merged;
                    return staticHistoryCache;
                }
                return fetch("答疑历史.json?v=" + Date.now(), { cache: "no-store" })
                    .then(function (resp) { return resp.ok ? resp.json() : null; })
                    .then(function (data) {
                        staticHistoryCache = data && Array.isArray(data.entries) ? data.entries : [];
                        return staticHistoryCache;
                    });
            })
            .catch(function () {
                staticHistoryCache = [];
                return [];
            });
        return staticHistoryPromise;
    }
    async function loadHistory(category) {
        if (window.__AI_HISTORY_LIGHT__) {
            if (window.MonthHistory && window.MonthHistory.refresh) window.MonthHistory.refresh();
            return;
        }
        if (window.ConversationStore && window.ConversationStore.ready) {
            await window.ConversationStore.ready;
        }
        historyCategory = category || "all";
        historyTabs.forEach(function (tab) {
            var active = tab.dataset.category === historyCategory;
            tab.classList.toggle("is-active", active);
            tab.setAttribute("aria-selected", active ? "true" : "false");
        });

        if (window.ConversationStore && window.ConversationStore.isInitialized("english") &&
            window.ConversationStore.isLegacyImported("english") &&
            (window.ConversationStore.entries("english").length ||
             window.ConversationStore.isDeleted("english"))) {
            var allStored = window.ConversationStore.entries("english");
            var stored = allStored.filter(function (entry) {
                return !historyCategory || historyCategory === "all" || entry.mode === historyCategory;
            });
            historyEntries = stored;
            renderHistory();
            return;
        }

        var archived = await loadStaticHistory();

        if (!connectionReady()) {
            historyEntries = mergeHistory([], archived, historyCategory);
            renderHistory();
            if (!historyEntries.length) {
                historyEmpty.hidden = false;
                historyEmpty.textContent = "还没有历史记录。云端请先点“连接设置”，或等待 答疑历史.json 上传。";
            }
            return;
        }

        historyEmpty.hidden = true;
        try {
            var url = apiUrl("/api/tutor-log?category=" +
                encodeURIComponent(historyCategory) + "&limit=20");
            var resp = await fetchWithTimeout(url, {
                cache: "no-store",
                headers: requestHeaders(false)
            }, 12000);
            var data = await resp.json();
            if (!resp.ok || !data.ok) throw new Error((data && data.error) || ("HTTP " + resp.status));
            historyEntries = mergeHistory(
                Array.isArray(data.entries) ? data.entries : [],
                archived,
                historyCategory
            );
            renderHistory();
        } catch (error) {
            historyEntries = mergeHistory([], archived, historyCategory);
            renderHistory();
            if (!historyEntries.length) {
                historyEmpty.hidden = false;
                if (error.message && /401|口令/.test(error.message)) {
                    historyEmpty.textContent = "读取日志失败：访问口令不正确。点“连接设置”检查。";
                } else if (connection.mode === "cloud") {
                    historyEmpty.textContent = "读取云端日志失败：" + (error.message || "未知错误") +
                        "。如果刚部署，刷新页面或检查 Worker。";
                } else {
                    historyEmpty.textContent = "读取日志失败：" + (error.message || "未知错误") +
                        "。如果服务刚更新过，请重启 8767 服务。";
                }
            }
        }
    }

    function toggleCloudFields() {
        cloudFields.hidden = connectionMode.value !== "cloud";
    }

    function fillProviderFields() {
        var profile = dialogProfiles[dialogProvider] || { url: "", token: "" };
        cloudProvider.value = dialogProvider;
        cloudUrl.value = profile.url;
        cloudToken.value = profile.token;
    }

    function syncProviderFields() {
        dialogProfiles[dialogProvider] = {
            url: normalizeBase(cloudUrl.value),
            token: String(cloudToken.value || "").trim()
        };
    }

    function openConnectionDialog() {
        connectionMode.value = connection.mode;
        dialogProfiles = {
            cloudflare: normalizeProfile(connection.profiles.cloudflare),
            domestic: normalizeProfile(connection.profiles.domestic)
        };
        dialogProvider = connection.provider;
        fillProviderFields();
        toggleCloudFields();
        connectionNote.textContent = connection.mode === "cloud"
            ? "云端模式：当前线路 " + (dialogProvider === "domestic" ? "国内 SCF" : "Cloudflare") +
              "。地址和口令默认不保存，勾选后才保存在浏览器。"
            : "本地模式：需要先启动 8767 服务。只想在电脑上用，选这个最省事。";
        connectionNote.className = "connection-note";
        if (connectionRemember) connectionRemember.checked = rememberConnection;
        updateRememberHint();
        if (!connectionDialog.open) connectionDialog.showModal();
    }

    function readConnectionForm() {
        syncProviderFields();
        return normalizeConnection({
            mode: connectionMode.value,
            provider: dialogProvider,
            profiles: dialogProfiles
        });
    }

    function validateConnectionForm(value) {
        if (value.mode !== "cloud") return "";
        var profile = value.profiles[value.provider] || { url: "", token: "" };
        if (!profile.url) return "请填云端地址。";
        if (!isSecureCloudUrl(profile.url)) {
            return "地址必须是 https://…；本地测试可用 http://127.0.0.1:端口。";
        }
        if (profile.token.length < 8) {
            return "访问口令至少 8 位；建议使用 24 位以上随机字符串。";
        }
        return "";
    }

    async function testConnectionFromDialog() {
        var value = readConnectionForm();
        var error = validateConnectionForm(value);
        if (error) {
            connectionNote.textContent = error;
            connectionNote.className = "connection-note is-error";
            return;
        }
        var profile = value.profiles[value.provider] || { url: "", token: "" };
        var base = value.mode === "cloud" ? profile.url : localBase();
        var url = (base ? base : "") + "/api/health";
        connectionNote.textContent = "正在测试连接…";
        connectionNote.className = "connection-note";
        try {
            var resp = await fetchWithTimeout(url, { cache: "no-store" }, 8000);
            var data = await resp.json();
            if (!resp.ok || !data.ok) throw new Error("健康检查失败");

            if (value.mode === "cloud") {
                var logUrl = (base ? base : "") + "/api/tutor-log?category=all&limit=1";
                var logResp = await fetchWithTimeout(logUrl, {
                    cache: "no-store",
                    headers: { "X-Tutor-Token": profile.token }
                }, 8000);
                var logData = await logResp.json().catch(function () { return null; });
                if (!logResp.ok || !logData || !logData.ok) {
                    throw new Error((logData && logData.error) || "访问口令校验失败");
                }
            }

            connectionNote.textContent = "连接正常" +
                (data.has_key === false || data.api_key === false ? "，但缺少 API Key。" : "。") +
                (data.kv_bound === false ? " KV 未绑定。" : "");
            connectionNote.className = "connection-note is-ok";
        } catch (error) {
            connectionNote.textContent = "连接失败：" + (error.message || "未知错误");
            connectionNote.className = "connection-note is-error";
        }
    }

    function saveConnectionFromDialog(event) {
        event.preventDefault();
        var value = readConnectionForm();
        var error = validateConnectionForm(value);
        if (error) {
            connectionNote.textContent = error;
            connectionNote.className = "connection-note is-error";
            return;
        }
        rememberConnection = Boolean(connectionRemember && connectionRemember.checked);
        try { localStorage.setItem(REMEMBER_KEY, String(rememberConnection)); } catch (error) { /* ignore */ }
        connection = value;
        saveConnection(value);
        updateRememberHint();
        connectionDialog.close();
        updateHistoryNote();
        showToast(value.mode === "cloud"
            ? "已切换到" + (value.provider === "domestic" ? "国内 SCF" : "Cloudflare") + "。"
            : "已切换到本地服务。");
        checkService();
        syncConversationRemote().then(function () { loadHistory(historyCategory); });
    }

    modeTabs.forEach(function (tab) {
        tab.addEventListener("click", function () {
            setMode(tab.dataset.mode);
        });
    });

    questionEl.addEventListener("input", updateCharCount);
    questionEl.addEventListener("keydown", function (event) {
        if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
            event.preventDefault();
            submitQuestion();
        }
    });

    askBtn.addEventListener("click", submitQuestion);
    copyBtn.addEventListener("click", copyAnswer);
    historyRefresh.addEventListener("click", function () {
        loadHistory(historyCategory);
    });
    if (historyExport) historyExport.addEventListener("click", exportHistory);
    historyTabs.forEach(function (tab) {
        tab.addEventListener("click", function () {
            loadHistory(tab.dataset.category || "all");
        });
    });

    connectionBtn.addEventListener("click", openConnectionDialog);
    connectionClose.addEventListener("click", function () {
        connectionDialog.close();
    });
    connectionMode.addEventListener("change", toggleCloudFields);
    cloudProvider.addEventListener("change", function () {
        syncProviderFields();
        dialogProvider = cloudProvider.value;
        fillProviderFields();
        connectionNote.textContent = dialogProvider === "domestic"
            ? "国内 SCF：地址填腾讯云 API 网关默认域名，口令填 SCF 的 PROXY_TOKEN。"
            : "Cloudflare：地址填 workers.dev，口令填 Worker 的 TUTOR_ACCESS_TOKEN。";
        connectionNote.className = "connection-note";
    });
    connectionTest.addEventListener("click", testConnectionFromDialog);
    connectionForm.addEventListener("submit", saveConnectionFromDialog);
    connectionDialog.addEventListener("close", function () {
        connectionNote.className = "connection-note";
    });

    setMode(currentMode);
    updateCharCount();
    showAnswerState("empty");
    updateHistoryNote();
    checkService();
    if (window.ConversationStore && window.ConversationStore.setRemote) {
        syncConversationRemote().then(function () { loadHistory("all"); });
    } else {
        loadHistory("all");
    }

    window.TutorRenderAnswer = function (text) {
        return renderMarkdown(text || "");
    };
    window.TutorReloadHistory = function () {
        loadHistory(historyCategory);
    };

    function syncConversationRemote() {
        if (!window.ConversationStore || !window.ConversationStore.setRemote) return;
        var cloud = connection.mode === "cloud";
        var profile = activeProfile();
        if (cloud && profile && profile.url) {
            // 云端问答也写入云端对话；同时镜像到本地 8767，保证本地历史立即更新。
            if (window.ConversationStore.setMirror) {
                window.ConversationStore.setMirror("http://127.0.0.1:8767", "english", "");
            }
            return window.ConversationStore.setRemote(
                normalizeBase(profile.url),
                "english",
                profile.token || ""
            );
        }
        if (window.ConversationStore.setMirror) {
            window.ConversationStore.setMirror("", "english", "");
        }
        return window.ConversationStore.setRemote("http://127.0.0.1:8767", "english", "");
    }
    window.addEventListener("tutor-conversations-ready", function () {
        loadHistory(historyCategory);
    });
})();
