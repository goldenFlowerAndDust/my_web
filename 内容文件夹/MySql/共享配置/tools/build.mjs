import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const HERE = import.meta.dirname;
const ROOT = path.resolve(HERE, "..", "..");
const CFG = JSON.parse(fs.readFileSync(path.join(ROOT, "共享配置", "配置.json"), "utf8"));
const OUT = path.join(ROOT, CFG.output || "html");
const SOURCE_ROOT = CFG.sourceRoot || ".";
const EXCLUDES = new Set(CFG.exclude || []);
const HOME = CFG.home || "../../自建本地网站/导航栏内容/博客/MySQL博客.html";
const SITE_HOME = CFG.siteHome || path
  .relative(OUT, path.resolve(ROOT, "..", "..", "index.html"))
  .split(path.sep)
  .join("/");
/* 版本号取内容指纹，不用时间戳：内容没变，生成物就完全一致，配合 writeIfChanged 保住原 mtime */
let BUILD_ID = String(Date.now());
/* 2026-12-20：给 CSS/米白开关 JS 用 mtime 版本号，避免换色后仍吃旧缓存。
   2026-12-23：目录/阅读页 JS 与构建脚本也计入；本轮 docs 内容不变（buildId 不变），
   必须靠它让 mysql-index.js / mysql-view.js / data.js 的缓存 URL 一起变化。 */
const ASSET_VERSION = (() => {
  let latest = 0;
  for (const rel of [
    "共享配置/css/mysql-notes.css",
    "共享配置/js/paper.js",
    "共享配置/js/mysql-index.js",
    "共享配置/js/mysql-view.js",
    "共享配置/tools/build.mjs",
  ]) {
    try { latest = Math.max(latest, fs.statSync(path.join(ROOT, rel)).mtimeMs); } catch { /* 文件缺失时忽略 */ }
  }
  return String(Math.floor(latest));
})();

const escapeHtml = (value) => String(value ?? "")
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;");

/* 内容没变就不写：保住生成物原 mtime，连续构建不刷新时间 */
const writeIfChanged = (target, content) => {
  try {
    if (fs.existsSync(target) && fs.readFileSync(target, "utf8") === content) return false;
  } catch { /* 读不到就当要写 */ }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content, "utf8");
  return true;
};

const SQL_KEYWORDS = new Set(`
select from where group by having order limit offset insert into values update set delete
create table alter drop truncate database index view partition primary key foreign references
unique not null default auto_increment check constraint join inner left right full outer cross
on as and or in like between is exists union all distinct case when then else end asc desc
show use describe explain begin commit rollback transaction start grant revoke if
`.trim().split(/\s+/));

const SQL_FUNCTIONS = new Set(`
count sum avg min max round concat length substr substring trim upper lower now date year month day
coalesce ifnull nullif cast convert group_concat row_number over dense_rank rank lag lead
`.trim().split(/\s+/));

const highlightLine = (line, state) => {
  let out = "";
  let i = 0;
  while (i < line.length) {
    if (state.block) {
      const end = line.indexOf("*/", i);
      if (end < 0) {
        out += `<span class="sql-comment">${escapeHtml(line.slice(i))}</span>`;
        return out;
      }
      out += `<span class="sql-comment">${escapeHtml(line.slice(i, end + 2))}</span>`;
      i = end + 2;
      state.block = false;
      continue;
    }
    if (line.startsWith("/*", i)) {
      state.block = true;
      continue;
    }
    if (line.startsWith("--", i) || line[i] === "#") {
      out += `<span class="sql-comment">${escapeHtml(line.slice(i))}</span>`;
      return out;
    }
    const ch = line[i];
    if (ch === "'" || ch === '"' || ch === "`") {
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === "\\" && j + 1 < line.length) { j += 2; continue; }
        if (line[j] === ch) { j += 1; break; }
        j += 1;
      }
      out += `<span class="sql-string">${escapeHtml(line.slice(i, j))}</span>`;
      i = j;
      continue;
    }
    if (/\d/.test(ch)) {
      const m = line.slice(i).match(/^\d+(?:\.\d+)?/);
      out += `<span class="sql-number">${escapeHtml(m[0])}</span>`;
      i += m[0].length;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      const m = line.slice(i).match(/^[A-Za-z_][A-Za-z0-9_$]*/);
      const word = m[0];
      const lower = word.toLowerCase();
      if (SQL_KEYWORDS.has(lower)) out += `<span class="sql-keyword">${escapeHtml(word)}</span>`;
      else if (SQL_FUNCTIONS.has(lower)) out += `<span class="sql-function">${escapeHtml(word)}</span>`;
      else out += `<span class="sql-ident">${escapeHtml(word)}</span>`;
      i += word.length;
      continue;
    }
    if (/[=<>!+\-*/%|&^~]/.test(ch)) {
      out += `<span class="sql-operator">${escapeHtml(ch)}</span>`;
      i += 1;
      continue;
    }
    out += escapeHtml(ch);
    i += 1;
  }
  return out;
};

const highlightSql = (sql) => {
  const state = { block: false };
  return sql.replace(/\r\n/g, "\n").split("\n").map((line, index) => (
    `<div class="sql-line"><span class="ln">${index + 1}</span><code>${highlightLine(line, state)}</code></div>`
  )).join("\n");
};

const walk = (dir, base = dir, list = []) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (EXCLUDES.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, base, list);
    else if (/\.sql$/i.test(entry.name)) list.push(path.relative(base, full));
  }
  return list;
};

const describePath = (relative) => {
  const parts = relative.split(path.sep);
  const area = parts.length > 1 ? (parts[0] || "其他") : "其他";
  const category = parts.length > 2 ? (parts[1] || area) : area;
  return { area, category };
};

const areaOrder = new Map((CFG.areaOrder || []).map((name, index) => [name, index]));
const categoryOrder = new Map();
for (const [area, names] of Object.entries(CFG.categoryOrder || {})) {
  (names || []).forEach((name, index) => categoryOrder.set(area + "\u0000" + name, index));
}
const noteOrder = new Map((CFG.noteOrder || []).map((name, index) => [name, index]));

const summarize = (sql) => {
  const lines = sql.replace(/\r\n/g, "\n").split("\n").map((line) => line.trim()).filter(Boolean);
  for (const line of lines) {
    if (line.startsWith("/*") || line.startsWith("*/") || line.startsWith("*")) continue;
    if (line.startsWith("--") || line.startsWith("#")) {
      const text = line.replace(/^--\s?|^#\s?/g, "").trim();
      if (text.length >= 4) return text.length > 110 ? text.slice(0, 110) + "…" : text;
    }
  }
  const first = lines.find((line) => !/^[#]/.test(line) && !line.startsWith("/*") && !line.startsWith("*/") && !line.startsWith("*")) || "";
  return first.length > 110 ? first.slice(0, 110) + "…" : first || "SQL 学习笔记";
};

const docs = walk(ROOT)
  .map((relative) => {
    const full = path.join(ROOT, relative);
    const sql = fs.readFileSync(full, "utf8").replace(/^\uFEFF/, "");
    const source = relative.split(path.sep).join("/");
    const { area, category } = describePath(relative);
    const base = path.basename(relative, path.extname(relative));
    const stat = fs.statSync(full);
    return {
      slug: source.replace(/\.sql$/i, ""),
      source,
      area,
      category,
      title: base,
      summary: summarize(sql),
      lines: sql.replace(/\r\n/g, "\n").split("\n").length,
      chars: sql.replace(/\s/g, "").length,
      updated: stat.mtime.toISOString().slice(0, 10),
      mtime: stat.mtime.toISOString(),
      birthtime: stat.birthtime ? stat.birthtime.toISOString() : "",
      hash: crypto.createHash("sha256").update(sql, "utf8").digest("hex"),
      raw: sql,
      id: crypto.createHash("sha1").update(source, "utf8").digest("hex").slice(0, 10),
    };
  })
  .sort((a, b) => {
    const ar = (areaOrder.get(a.area) ?? 999) - (areaOrder.get(b.area) ?? 999);
    if (ar) return ar;
    const cr = (categoryOrder.get(a.area + "\u0000" + a.category) ?? 999)
      - (categoryOrder.get(b.area + "\u0000" + b.category) ?? 999);
    if (cr) return cr;
    const na = noteOrder.get(path.basename(a.source, ".sql")) ?? 999;
    const nb = noteOrder.get(path.basename(b.source, ".sql")) ?? 999;
    if (na !== nb) return na - nb;
    return a.title.localeCompare(b.title, "zh-CN");
  });

docs.forEach((doc, index) => { doc.order = index; });

/* 从同一份已过 exclude、已按旧规则排序的 docs 的 source 派生「真实目录树」。
   只增 tree：节点里存 data.docs 的下标，不复制正文 / raw，也不新增 readdir 或空目录。
   顶层沿用 CFG.areaOrder，二级沿用 CFG.categoryOrder，文件沿用 CFG.noteOrder；
   未配置的同级名称按中文自然序。目录先、文件后。旧 docs 的排序完全不动。 */
const TREE_COLLATOR = new Intl.Collator("zh-Hans-CN", { numeric: true });
const buildFolderTree = (docs) => {
  const root = { name: "", path: "", folders: [], docs: [] };
  docs.forEach((doc, index) => {
    const parts = String(doc.source || "").split("/").filter(Boolean);
    parts.pop(); // 去掉文件名，文件名不参与建目录
    let node = root;
    for (let depth = 0; depth < parts.length; depth += 1) {
      let child = node.folders.find((folder) => folder.name === parts[depth]);
      if (!child) {
        child = { name: parts[depth], path: parts.slice(0, depth + 1).join("/"), folders: [], docs: [] };
        node.folders.push(child);
      }
      node = child;
    }
    node.docs.push(index);
  });
  const folderRank = (parentName, name, depth) => {
    if (depth === 0) return areaOrder.get(name) ?? Infinity;
    if (depth === 1) return categoryOrder.get(parentName + "\u0000" + name) ?? Infinity;
    return Infinity;
  };
  const noteName = (doc) => path.basename(String(doc.source || ""), ".sql");
  const sortNode = (node, depth) => {
    node.folders.sort((a, b) => {
      const ar = folderRank(node.name, a.name, depth);
      const br = folderRank(node.name, b.name, depth);
      if (ar !== br) return ar < br ? -1 : 1;
      return TREE_COLLATOR.compare(a.name, b.name);
    });
    node.docs.sort((a, b) => {
      const na = noteOrder.get(noteName(docs[a])) ?? Infinity;
      const nb = noteOrder.get(noteName(docs[b])) ?? Infinity;
      if (na !== nb) return na < nb ? -1 : 1;
      return TREE_COLLATOR.compare(String(docs[a].title || ""), String(docs[b].title || "")) || a - b;
    });
    node.folders.forEach((folder) => sortNode(folder, depth + 1));
  };
  sortNode(root, 0);
  return root;
};

/* 双时间：createdAt 第一次创建，updatedAt 最后一次内容变化。
   清单持久化，构建本身不刷新创建时间。 */
const timesPath = path.join(OUT, "_meta", "file-times.json");
let times = {};
try { times = JSON.parse(fs.readFileSync(timesPath, "utf8")); } catch { times = {}; }
for (const doc of docs) {
  const old = times[doc.source] || {};
  const birth = doc.birthtime && !doc.birthtime.startsWith("1970") ? doc.birthtime : doc.mtime;
  doc.createdAt = old.createdAt || birth;
  doc.updatedAt = old.hash && old.hash === doc.hash ? (old.updatedAt || doc.mtime) : doc.mtime;
  // 复制/移动过的文件，birthtime 可能晚于 mtime；不让“更新时间”早于“创建时间”
  if (doc.updatedAt < doc.createdAt) doc.updatedAt = doc.createdAt;
  doc.created = doc.createdAt.slice(0, 10);
  doc.updated = doc.updatedAt.slice(0, 10);
  doc.updatedFull = doc.updatedAt.slice(0, 16).replace("T", " ");
  times[doc.source] = { createdAt: doc.createdAt, updatedAt: doc.updatedAt, hash: doc.hash };
}
writeIfChanged(timesPath, JSON.stringify(times, null, 2) + "\n");

/* 内容指纹：docs 的 hash 汇总，代替时间戳 */
BUILD_ID = crypto.createHash("sha1").update(docs.map((doc) => doc.hash).join("|")).digest("hex").slice(0, 10);

const nowText = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

const sourceComment = (source) => `<!-- source: ${source} -->\n<!-- source-root: MySql -->\n`;
const htmlHead = (title) => `<!DOCTYPE html>
<html lang="zh-CN" data-theme="light">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Cache-Control" content="no-cache, no-store, must-revalidate">
<title>${escapeHtml(title)}</title>
<link rel="stylesheet" href="../共享配置/css/mysql-notes.css?v=${ASSET_VERSION}">
<script src="../共享配置/js/paper.js?v=${ASSET_VERSION}" defer></script>
<script>try{document.documentElement.dataset.theme=localStorage.getItem("programmingTutor.theme")||"dark"}catch(e){}</script>
</head>`;

const themeButton = `<button class="icon-btn" type="button" data-theme-toggle>亮色</button>`;
const themeScript = `<script>
(() => {
  const root = document.documentElement, KEY = "programmingTutor.theme";
  const apply = (theme) => {
    root.dataset.theme = theme === "light" ? "light" : "dark";
    document.querySelectorAll("[data-theme-toggle]").forEach((b) => { b.textContent = root.dataset.theme === "dark" ? "亮色" : "暗色"; });
  };
  apply(localStorage.getItem(KEY) || root.dataset.theme || "dark");
  document.querySelectorAll("[data-theme-toggle]").forEach((b) => b.addEventListener("click", () => {
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    localStorage.setItem(KEY, next); apply(next);
  }));
})();
</script>`;

const renderDoc = (doc, prev, next) => `${sourceComment(doc.source)}${htmlHead(`${doc.title} · MySQL 笔记`)}
<body class="doc-page">
<script>if (location.search.includes("embed=1")) document.body.classList.add("is-embed");</script>
<nav class="topbar">
  <a class="topbar-back" href="index.html?v=${BUILD_ID}#all">← 目录</a>
  <span class="topbar-title">${escapeHtml(doc.title)}</span>
  <div class="topbar-actions">
    <a class="icon-btn" href="../../../${HOME}" title="返回 MySQL 博客">← 博客</a>
    <a class="icon-btn" href="../../../${SITE_HOME}" title="返回网站主页">⌂ 主页</a>
    ${themeButton}
  </div>
</nav>
<main class="doc-page">
  <header class="doc-head">
    <div>
      <span class="hero-kicker">${escapeHtml(doc.area)} · ${escapeHtml(doc.category)}</span>
      <h1>${escapeHtml(doc.title)}</h1>
      <div class="doc-meta">
        <span>来源：${escapeHtml(doc.source)}</span>
        <span>${doc.lines} 行</span>
        <span>创建 ${doc.created}</span>
        <span>更新 ${doc.updatedFull}${doc.created !== doc.updated ? " · 已更新" : ""}</span>
      </div>
    </div>
  </header>
  <section class="sql-card">
    <div class="sql-toolbar">
      <span class="sql-file">${escapeHtml(doc.source)}</span>
      <button class="copy-btn" type="button" id="copy-sql">复制 SQL</button>
    </div>
    <pre class="sql-code" id="sql-code">${highlightSql(doc.raw)}</pre>
    <textarea id="sql-raw" hidden>${escapeHtml(doc.raw)}</textarea>
  </section>
  <footer class="doc-foot">
    <span>${prev ? `<a href="${path.posix.relative(doc.dateDir, prev.dateDir) ? path.posix.relative(doc.dateDir, prev.dateDir) + "/" : ""}doc-${prev.id}.html?v=${BUILD_ID}">← ${escapeHtml(prev.title)}</a>` : ""}</span>
    <span>${next ? `<a href="${path.posix.relative(doc.dateDir, next.dateDir) ? path.posix.relative(doc.dateDir, next.dateDir) + "/" : ""}doc-${next.id}.html?v=${BUILD_ID}">${escapeHtml(next.title)} →</a>` : ""}</span>
  </footer>
</main>
${themeScript}
<script>
document.getElementById("copy-sql")?.addEventListener("click", async () => {
  const raw = document.getElementById("sql-raw").value;
  try { await navigator.clipboard.writeText(raw); document.getElementById("copy-sql").textContent = "已复制"; setTimeout(() => document.getElementById("copy-sql").textContent = "复制 SQL", 1300); }
  catch (e) { document.getElementById("copy-sql").textContent = "复制失败"; }
});
if (location.search.includes("embed=1")) {
  document.querySelectorAll(".doc-foot a").forEach((a) => {
    try {
      const url = new URL(a.href, location.href);
      url.searchParams.set("embed", "1");
      a.href = url.href;
    } catch (e) { /* file:// 下新旧浏览器都可忽略 */ }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && window.parent && window.parent !== window) {
      window.parent.postMessage({ type: "mysql-doc-escape" }, "*");
    }
  });
}
</script>
</body>
</html>`.replace(/href="\.\.\/共享配置\//g, 'href="../../../../共享配置/')
  .replace(/src="\.\.\/共享配置\//g, 'src="../../../../共享配置/')
  .replace(/href="index\.html\?v=/g, 'href="../../../index.html?v=');

const renderIndex = (docs, generatedAt) => {
  const areaCount = new Set(docs.map((doc) => doc.area)).size;
  const noteCount = docs.filter((doc) => doc.area === "笔记").length;
  return `${sourceComment("共享配置/配置.json")}${htmlHead("MySQL 笔记归档")}
<body class="index-page" data-view="folders">
<main class="index-shell">
  <header class="hero">
    <div class="hero-nav">
      <a class="hero-back" href="${SITE_HOME}">⌂ 网站主页</a>
      <a class="hero-back" href="${HOME}">← MySQL 博客</a>
    </div>
    <span class="hero-kicker">MYSQL · NOTES ARCHIVE</span>
    <h1>MySQL 笔记归档</h1>
    <p>${escapeHtml(CFG.description)}</p>
    <div class="hero-stats">
      <div class="stat"><strong>${docs.length}</strong><span>篇 SQL</span></div>
      <div class="stat"><strong>${areaCount}</strong><span>个文件夹</span></div>
      <div class="stat"><strong>${noteCount}</strong><span>篇笔记</span></div>
      <div class="stat"><strong>${BUILD_ID}</strong><span>内容版本</span></div>
    </div>
  </header>

  <div class="toolbar">
    <div class="browse-tabs" role="group" aria-label="浏览方式">
      <a class="browse-tab" id="tabFolders" href="index.html#dir=" aria-current="page">文件夹</a>
      <a class="browse-tab" id="tabAll" href="#all">全部文档</a>
    </div>
    <label class="search-box"><span>⌕</span><input id="q" type="search" placeholder="搜索标题、来源、注释…"><kbd>/</kbd></label>
    <div class="chips" id="chips"></div>
    <div class="date-filter" id="dateFilter">
      <span>日期</span>
      <select id="date-mode" aria-label="日期模式">
        <option value="created">初始日期</option>
        <option value="updated">修改日期</option>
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
    <a class="latest-link" id="latestLink" href="#" hidden>最新归档</a>
    <button class="reset-filters" id="resetFilters" type="button">重置筛选</button>
    ${themeButton}
    <span class="result-info" id="resultInfo" aria-live="polite"></span>
  </div>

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

  <main id="groups"></main>
  <div class="empty" id="empty">没有匹配的 SQL 笔记。</div>
</main>
<script src="data.js?v=${BUILD_ID}-${ASSET_VERSION}"></script>
<script src="../共享配置/js/mysql-index.js?v=${ASSET_VERSION}"></script>
${themeScript}
</body>
</html>`;
};

const renderView = (docs, generatedAt) => {
  return `${sourceComment("共享配置/配置.json")}${htmlHead("阅读 · MySQL 笔记")}
<body class="view-page">
<nav class="topbar">
  <a class="topbar-back" id="back-to-directory" href="index.html?v=${BUILD_ID}#all" title="返回笔记目录">← 目录</a>
  <span class="topbar-title" id="bar-title">MySQL 笔记</span>
  <div class="topbar-actions">
    <a class="icon-btn" href="../../../${HOME}" title="返回 MySQL 博客">← 博客</a>
    <a class="icon-btn" href="../../../${SITE_HOME}" title="返回网站主页">⌂ 主页</a>
    ${themeButton}
  </div>
</nav>
<div class="reader-shell">
  <aside class="side">
    <div class="side-head"><strong>SQL 笔记</strong><span id="side-count">${docs.length} 篇</span></div>
    <label class="search-box"><span>⌕</span><input id="q" type="search" placeholder="搜索笔记…"></label>
    <nav class="doc-list" id="doc-list"></nav>
  </aside>
  <div class="frame-wrap">
    <iframe id="doc-frame" title="SQL 笔记正文"></iframe>
  </div>
</div>
<script src="data.js?v=${BUILD_ID}-${ASSET_VERSION}"></script>
<script src="../共享配置/js/mysql-view.js?v=${ASSET_VERSION}"></script>
${themeScript}
</body>
</html>`;
};

const generatedAt = nowText();
fs.mkdirSync(OUT, { recursive: true });
/* 只清根目录的旧平铺生成物；日期子目录交给 writeIfChanged 判断 */
for (const name of fs.readdirSync(OUT)) {
  if (/^(?:data\.js|data\.json|index\.html|view\.html|doc-[a-f0-9]+\.html)$/i.test(name)) fs.unlinkSync(path.join(OUT, name));
}

const pages = docs.map((doc) => {
  const [cy, cm, cd] = doc.created.split("-");
  const dateDir = `${cy}/${cm}/${cd}`;
  return { ...doc, dateDir, file: `${dateDir}/doc-${doc.id}.html` };
});
pages.forEach((doc, index) => {
  writeIfChanged(path.join(OUT, doc.file), renderDoc(doc, pages[index - 1], pages[index + 1]));
});
const folderTree = buildFolderTree(pages);
const indexData = {
  sourceRoot: SOURCE_ROOT,
  generatedFrom: "共享配置/配置.json",
  name: CFG.name,
  buildId: BUILD_ID,
  docs: pages.map(({ raw, mtime, birthtime, hash, ...doc }) => doc),
  tree: folderTree,
};
writeIfChanged(path.join(OUT, "data.json"), JSON.stringify(indexData, null, 2));
writeIfChanged(
  path.join(OUT, "data.js"),
  "// source: 共享配置/配置.json\n// source-root: MySql\nwindow.MYSQL_INDEX = " + JSON.stringify(indexData) + ";\n"
);
writeIfChanged(path.join(OUT, "index.html"), renderIndex(pages, generatedAt));
writeIfChanged(path.join(OUT, "view.html"), renderView(pages, generatedAt));

console.log(JSON.stringify({
  ok: true,
  sql: pages.length,
  html: pages.length,
  buildId: BUILD_ID,
  notes: pages.filter((doc) => doc.area === "笔记").length,
  queries: pages.filter((doc) => doc.area === "查询").length,
  areas: [...new Set(pages.map((doc) => doc.area))],
  output: path.relative(ROOT, OUT),
  first: pages[0]?.source,
}, null, 2));
