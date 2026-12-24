/* 2026-12-24 · 第二阶段四科全量 builder（JavaScript / HTML·CSS / Python）
   - 输入：共享配置/manifest.json 的 candidate（白名单 = 配置 roots + 黑名单保留）。
   - HTML 继续同标签直开原页面、不加 query/iframe；非 HTML 代码/文本（js/css/py/md/txt）
     生成 html/view/<id>.html 的只读渲染页：静态语法高亮，file:// 与 http:// 都可读。
   - 只读原文件，不改原 HTML/CSS/JS/PY；不改原样式；生成只在新站 html。 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { highlightCode } from "./code-highlight.mjs";

const HERE = import.meta.dirname;
const SHARED = path.resolve(HERE, "..");
const SITE = path.resolve(SHARED, "..");
const CONTENT_ROOT = path.resolve(SITE, "..");
const CFG = JSON.parse(fs.readFileSync(path.join(SHARED, "配置.json"), "utf8"));
const MANIFEST = JSON.parse(fs.readFileSync(path.join(SHARED, "manifest.json"), "utf8"));
const OUT = path.join(SITE, CFG.output || "html");
const ASSET_VERSION = (() => {
  let latest = 0;
  for (const rel of ["js/index.js", "js/code-view.js", "css/notes.css"]) {
    try { latest = Math.max(latest, fs.statSync(path.join(SHARED, rel)).mtimeMs); } catch { /* ignore */ }
  }
  return String(Math.floor(latest));
})();

const sha256 = (data) => crypto.createHash("sha256").update(data).digest("hex");
const decodeEntities = (text) => String(text || "").replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (whole, name) => {
  const n = name.toLowerCase();
  if (n.startsWith("#x")) return String.fromCodePoint(parseInt(n.slice(2), 16));
  if (n.startsWith("#")) return String.fromCodePoint(parseInt(n.slice(1), 10));
  return { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " " }[n] ?? whole;
});
const plainText = (html) => decodeEntities(String(html || "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
const genericTitle = /^(?:title|document|untitled|无标题|新建文档)$/i;
const titleOf = (html, filename) => {
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  for (const raw of [title?.[1], h1?.[1]]) {
    const candidate = plainText(raw).replace(/\.html?$/i, "").trim();
    if (candidate && !genericTitle.test(candidate)) return candidate;
  }
  return filename.replace(/\.html?$/i, "");
};
const titleOfFile = (text, filename, ext) => {
  if (ext === "html" || ext === "htm") return titleOf(text, filename);
  if (ext === "md") {
    const heading = text.match(/^\s*#\s+(.+?)\s*#*\s*$/m);
    if (heading) {
      const candidate = plainText(heading[1]).trim();
      if (candidate && !genericTitle.test(candidate)) return candidate;
    }
  }
  return filename.replace(/\.[^.]+$/, "");
};
const encodeUrlPath = (relative) => relative.split("/").map((part) => part === ".." ? part : encodeURIComponent(part)).join("/");
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[ch]));
const COLLATOR = new Intl.Collator("zh-Hans-CN", { numeric: true, sensitivity: "base" });
const CN_DIGIT = { 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const cnNumber = (text) => {
  const s = String(text || "");
  if (s === "十") return 10;
  const at = s.indexOf("十");
  if (at < 0) return CN_DIGIT[s] ?? 99;
  const left = at === 0 ? 1 : (CN_DIGIT[s.slice(0, at)] ?? 0);
  const right = at === s.length - 1 ? 0 : (CN_DIGIT[s.slice(at + 1)] ?? 0);
  return left * 10 + right;
};
/* 目录名/文件名常以中文课次开头：第三十八~三十九节…、七十七节…；只取开头的课次做自然排序。 */
const leadingLessonRank = (name) => {
  const m = String(name || "").match(/^第?([零一二两三四五六七八九十]+)/);
  return m ? cnNumber(m[1]) : 999;
};

const sourceAbs = (rel) => {
  const full = path.resolve(CONTENT_ROOT, rel);
  if (!(full === CONTENT_ROOT || full.startsWith(CONTENT_ROOT + path.sep))) throw new Error("manifest source leaves content root: " + rel);
  return full;
};
const candidates = (MANIFEST.entries || []).filter((entry) => entry.status === "candidate");
if (!candidates.length) throw new Error("manifest 没有 candidate");

const docs = [];
const contentDigest = crypto.createHash("sha256");
contentDigest.update(JSON.stringify((MANIFEST.entries || []).map((e) => [e.source, e.status, e.displayPath || ""])));
for (const entry of candidates) {
  const full = sourceAbs(entry.source);
  const stat = fs.statSync(full);
  if (!stat.isFile()) throw new Error("不是文件: " + entry.source);
  const bytes = fs.readFileSync(full);
  const hash = sha256(bytes);
  const html = bytes.toString("utf8").replace(/^\uFEFF/, "");
  const filename = path.posix.basename(entry.source);
  const ext = path.posix.extname(entry.source).slice(1).toLowerCase();
  const kind = ext === "htm" ? "html" : ext;
  const docId = crypto.createHash("sha1").update(entry.source, "utf8").digest("hex").slice(0, 10);
  const relativeFromHtml = path.relative(OUT, full).split(path.sep).join("/");
  const doc = {
    id: docId,
    source: entry.source,
    displayPath: entry.displayPath,
    sourceUrl: encodeUrlPath(relativeFromHtml),
    title: titleOfFile(html, filename, ext),
    kind,
    subject: entry.subject || "",
    size: stat.size,
    updated: stat.mtime.toISOString().slice(0, 10),
    created: stat.birthtime && stat.birthtime.getFullYear() > 2000 ? stat.birthtime.toISOString().slice(0, 10) : stat.mtime.toISOString().slice(0, 10),
    sha256: hash,
  };
  if (kind !== "html") doc.viewUrl = `view/${docId}.html`;
  docs.push(doc);
  contentDigest.update("\n" + entry.source + "\0" + hash);
}
const buildId = contentDigest.digest("hex").slice(0, 12);

const rootTree = { name: "", path: "", folders: [], docs: [] };
docs.forEach((doc, index) => {
  const parts = doc.displayPath.split("/").filter(Boolean);
  parts.pop();
  let node = rootTree;
  let seen = [];
  for (const part of parts) {
    seen.push(part);
    const p = seen.join("/");
    let child = node.folders.find((folder) => folder.name === part);
    if (!child) { child = { name: part, path: p, folders: [], docs: [] }; node.folders.push(child); }
    node = child;
  }
  node.docs.push(index);
});
const folderOrder = CFG.folderOrder || {};
const sortTree = (node) => {
  const preferred = folderOrder[node.path];
  node.folders.sort((a, b) => {
    if (preferred) {
      const ai = preferred.indexOf(a.name), bi = preferred.indexOf(b.name);
      const ar = ai < 0 ? Infinity : ai, br = bi < 0 ? Infinity : bi;
      if (ar !== br) return ar < br ? -1 : 1;
    }
    const lr = leadingLessonRank(a.name) - leadingLessonRank(b.name);
    if (lr !== 0) return lr;
    return COLLATOR.compare(a.name, b.name);
  });
  node.docs.sort((a, b) => {
    const lr = leadingLessonRank(path.posix.basename(docs[a].source)) - leadingLessonRank(path.posix.basename(docs[b].source));
    if (lr !== 0) return lr;
    return COLLATOR.compare(docs[a].title, docs[b].title) || COLLATOR.compare(docs[a].displayPath, docs[b].displayPath) || a - b;
  });
  for (const folder of node.folders) sortTree(folder);
};
sortTree(rootTree);

const data = {
  generatedFrom: "共享配置/配置.json + 共享配置/manifest.json",
  name: CFG.name,
  description: CFG.description,
  buildId,
  docs,
  tree: rootTree,
};
const escapeScriptJson = (value) => JSON.stringify(value).replace(/</g, "\\u003c");

const html = `<!DOCTYPE html>
<html lang="zh-CN" data-theme="light">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Cache-Control" content="no-cache, no-store, must-revalidate">
<title>${escapeHtml(CFG.name)} · 目录</title>
<link rel="stylesheet" href="../共享配置/css/notes.css?v=${ASSET_VERSION}">
</head>
<body class="index-page self-study-page" data-view="folders">
<div class="index-shell">
  <header class="hero">
    <div class="hero-nav">
      <a class="hero-back" href="../../../index.html">⌂ 网站主页</a>
    </div>
    <span class="hero-kicker">${escapeHtml(CFG.eyebrow || "PHASE 2 · JAVASCRIPT PILOT")}</span>
    <h1>${escapeHtml(CFG.name)}</h1>
    <p>${escapeHtml(CFG.description)}</p>
    <div class="hero-stats" id="hero-stats">
      <div class="stat"><strong>${docs.length}</strong><span>篇文档</span></div>
      <div class="stat"><strong>${rootTree.folders.length}</strong><span>个来源</span></div>
      <div class="stat"><strong>${buildId}</strong><span>内容版本</span></div>
    </div>
  </header>

  <section class="toolbar" aria-label="搜索与筛选">
    <div class="browse-tabs" role="group" aria-label="浏览方式">
      <a class="browse-tab" id="tabFolders" href="#dir=" aria-current="page">文件夹</a>
      <a class="browse-tab" id="tabAll" href="#all">全部文档</a>
    </div>
    <label class="search-box" for="allSearch">
      <span aria-hidden="true">⌕</span>
      <input id="allSearch" type="search" autocomplete="off" placeholder="搜索标题、路径、类型、分类…" aria-label="搜索全部自学笔记">
      <kbd>/</kbd>
    </label>
    <div class="chips" id="chips" role="group" aria-label="按科组筛选"></div>
    <button class="icon-btn" id="theme" type="button" aria-label="切换深色模式">☾</button>
  </section>

  <section class="filters" aria-label="筛选、排序与跳转">
    <label class="select-box">类型
      <select id="typeFilter" aria-label="按文件类型筛选">
        <option value="all">全部</option>
        <option value="html">HTML</option>
        <option value="js">JS</option>
        <option value="css">CSS</option>
        <option value="py">PY</option>
        <option value="md">MD</option>
        <option value="txt">TXT</option>
      </select>
    </label>
    <label class="select-box">显示
      <select id="typeMode" title="严格只显示该类型文件；包含组显示含该类型文件的整组">
        <option value="strict">严格筛选</option>
        <option value="group">包含组</option>
      </select>
    </label>
    <div class="date-filter" id="dateFilter">
      <span>日期</span>
      <select id="filter-date-mode" aria-label="日期类型">
        <option value="updated">修改日期</option>
        <option value="created">初始日期</option>
      </select>
      <input id="filter-year" type="number" min="2000" max="2100" placeholder="年" aria-label="筛选年份" list="filter-year-options">
      <datalist id="filter-year-options"></datalist>
      <select id="filter-month" aria-label="筛选月份">
        <option value="">全部月</option>
        <option value="01">1 月</option>
        <option value="02">2 月</option>
        <option value="03">3 月</option>
        <option value="04">4 月</option>
        <option value="05">5 月</option>
        <option value="06">6 月</option>
        <option value="07">7 月</option>
        <option value="08">8 月</option>
        <option value="09">9 月</option>
        <option value="10">10 月</option>
        <option value="11">11 月</option>
        <option value="12">12 月</option>
      </select>
      <div class="day-picker">
        <button class="day-toggle" id="filter-day" type="button" aria-label="筛选日期" aria-expanded="false">全部日</button>
        <div class="day-popover" id="filter-day-popover" hidden>
          <p class="day-popover-title">选日期</p>
          <div class="day-grid" id="filter-day-grid"></div>
        </div>
      </div>
    </div>
    <label class="select-box">跳到
      <select id="groupJump"><option value="">全部分组</option></select>
    </label>
    <label class="select-box">排序
      <select id="sort">
        <option value="default">文件夹顺序</option>
        <option value="updated">最近更新</option>
        <option value="title">标题</option>
      </select>
    </label>
    <button class="reset-filters" id="resetFilters" type="button">重置筛选</button>
    <a class="latest-link" id="latestLink" href="#" hidden>最新归档</a>
    <span class="result-info" id="resultInfo" role="status" aria-live="polite"></span>
  </section>

  <p class="search-hint">多个关键词用空格（全部满足）；可用 <code>date:2026-11-28</code>、<code>cat:完整项目</code>、<code>type:js</code>、<code>title:从零</code>，也可用 <code>-关键词</code> 排除。</p>
  <button class="today-banner" id="todayBanner" type="button" hidden></button>

  <section class="folder-view" id="folderView" aria-labelledby="folderTitle">
    <div class="folder-tools">
      <a class="folder-up" id="folderUp" href="#dir=" hidden>← 上一级</a>
      <nav class="folder-breadcrumb" id="folderBreadcrumb" aria-label="当前文件夹路径"></nav>
    </div>
    <div class="folder-head">
      <h2 class="folder-title" id="folderTitle" tabindex="-1">根目录</h2>
      <span class="folder-info" id="folderInfo"></span>
    </div>
    <p class="sr-only" id="folderLive" role="status" aria-live="polite" aria-atomic="true"></p>
    <div class="folder-grid" id="folderGrid"></div>
  </section>

  <section class="all-view" id="allView" aria-label="全部文档">
    <main id="groups"></main>
    <div class="empty" id="empty">
      <strong>没有找到匹配内容</strong>
      <span>换个关键词，或点“重置筛选”清除筛选。</span>
    </div>
  </section>
</div>
<button class="back-top" type="button" aria-label="返回顶部">↑</button>
<footer class="page-footer"><span>${escapeHtml(CFG.name)} · 第二阶段</span><span>生成版本 ${buildId}</span></footer>
<script src="./data.js?v=${buildId}-${ASSET_VERSION}"></script>
<script src="../共享配置/js/index.js?v=${ASSET_VERSION}"></script>
</body>
</html>`;

const writeIfChanged = (target, content) => {
  try { if (fs.readFileSync(target, "utf8") === content) return false; } catch { /* new file */ }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content, "utf8");
  return true;
};

/* 非 HTML 文档（JS/CSS/PY/MD/TXT）→ 静态代码阅读页。
   语法高亮在 build 时生成本地 span；不走外网，file:// 也能读，不修改原文件。
   返回链接保留所在文件夹 #dir=…，可选回学习主页、网站主页、问 AI。 */
const viewDir = path.join(OUT, "view");
const kindUpper = (kind) => ({ js: "JS", css: "CSS", py: "PY", md: "MD", txt: "TXT", mjs: "MJS", cjs: "CJS" }[kind] || String(kind).toUpperCase());
let viewCount = 0;
for (const doc of docs) {
  if (doc.kind === "html") continue;
  const text = fs.readFileSync(path.join(CONTENT_ROOT, doc.source), "utf8").replace(/^\uFEFF/, "");
  const lineCount = text.replace(/\r\n?/g, "\n").split("\n").length;
  const folderHash = "#dir=" + encodeURIComponent(path.posix.dirname(doc.displayPath));
  const hubFile = doc.subject === "Python" ? "python博客.html" : doc.subject === "JavaScript" ? "JavaScript博客.html" : doc.kind === "css" ? "CSS博客.html" : "HTML博客.html";
  const aiLang = doc.subject === "Python" ? "python" : doc.subject === "JavaScript" ? "javascript" : "web";
  const title = `${doc.title} · 自学笔记`;
  const page = `<!DOCTYPE html>
<html lang="zh-CN" data-theme="light" data-size="m">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Cache-Control" content="no-cache, no-store, must-revalidate">
<title>${escapeHtml(title)}</title>
<script>try{document.documentElement.dataset.theme=localStorage.getItem("dsh-notes-theme")||localStorage.getItem("programmingTutor.theme")||"light"}catch(e){}</script>
<link rel="stylesheet" href="../../共享配置/css/notes.css?v=${ASSET_VERSION}">
</head>
<body class="reader-page">
<header class="topbar">
  <a class="topbar-back" id="back-to-directory" href="../index.html${folderHash}">← 目录</a>
  <span class="topbar-title">${kindUpper(doc.kind)} · 自学笔记</span>
  <div class="topbar-actions">
    <a class="icon-btn" href="../../../自建本地网站/导航栏内容/博客/${hubFile}">← 学习主页</a>
    <a class="icon-btn" href="../../../../index.html" title="返回网站主页">⌂ 网站主页</a>
    <a class="icon-btn" href="../../../AI答疑/编程语言AI/index.html?lang=${aiLang}">问 AI</a>
    <button class="icon-btn" id="copy" type="button" aria-label="复制源文件">复制</button>
    <button class="icon-btn" id="theme" type="button" aria-label="切换深色模式">☾</button>
  </div>
</header>
<main class="reader-shell reader-single">
  <div class="doc-wrap">
    <header class="doc-head">
      <span class="card-tag">${escapeHtml(kindUpper(doc.kind))}</span>
      <h1>${escapeHtml(doc.title)}</h1>
      <div class="doc-meta"><span>${lineCount} 行 · ${doc.size} B · 静态只读渲染</span><span>${escapeHtml(doc.displayPath)}</span></div>
    </header>
    <article class="doc" id="doc">${highlightCode(text, doc.kind)}</article>
    <p class="search-hint">原文件未改，本页是只读语法高亮渲染；<a href="${escapeHtml(doc.sourceUrl)}">查看原始文件</a>。返回目录请用「← 目录」或浏览器后退。</p>
  </div>
</main>
<footer class="page-footer"><span>${escapeHtml(CFG.name)} · ${escapeHtml(kindUpper(doc.kind))} 阅读</span><span>生成版本 ${buildId}</span></footer>
<script src="../../共享配置/js/code-view.js?v=${ASSET_VERSION}"></script>
</body>
</html>`;
  writeIfChanged(path.join(viewDir, `${doc.id}.html`), page);
  viewCount++;
}
writeIfChanged(path.join(OUT, "data.json"), JSON.stringify(data, null, 2) + "\n");
writeIfChanged(path.join(OUT, "data.js"), "// source: 共享配置/配置.json + 共享配置/manifest.json\n// source-root: 自学笔记站（第二阶段四科全量；原源不改）\nwindow.SELF_STUDY_INDEX = " + escapeScriptJson(data) + ";\n");
writeIfChanged(path.join(OUT, "index.html"), html);

console.log(JSON.stringify({
  ok: true,
  site: CFG.name,
  docs: docs.length,
  views: viewCount,
  manifest: { scanned: MANIFEST.counts?.scanned, candidate: MANIFEST.counts?.candidate, excluded: MANIFEST.counts?.excluded },
  buildId,
  assetVersion: ASSET_VERSION,
  roots: rootTree.folders.map((f) => f.name),
  output: path.relative(SITE, OUT),
}, null, 2));
