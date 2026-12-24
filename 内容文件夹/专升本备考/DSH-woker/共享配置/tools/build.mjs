/* ==========================================================================
   专升本 · 笔记归档构建
   用法：node 共享配置/tools/build.mjs   （或双击 共享配置/构建笔记.bat）
   作用：扫描 DSH-woker 下各科目文件夹的 .md
         → 生成 html/ 目录页、逐篇 HTML、index.html 与 view.html
   分类：顶层分类 = DSH-woker 的一级文件夹（英语 / 数学 / 信息技术 / 政治）
         内层分组 = 一级文件夹下的第一层文件夹（语法 / 后缀 / 词根 / 构词 …）
   ========================================================================== */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");

/* 静态资源版本号：取共享样式/脚本的最新修改时间。
   链接带 ?v=<版本> 后，改完 css/js 刷新即可生效，不会被浏览器旧缓存顶掉。 */
const SHARED_DIR = path.join(ROOT, "共享配置");
const CFG = JSON.parse(fs.readFileSync(path.join(SHARED_DIR, "配置.json"), "utf8"));
const OUTPUT_DIR = path.join(ROOT, CFG.output || "html");
/* 网站主页：my_web/index.html（从 html/ 出发的相对路径）
   ROOT = 专升本备考/DSH-woker，向上三层是 my_web */
const SITE_HOME = path
  .relative(OUTPUT_DIR, path.resolve(ROOT, "..", "..", "..", "index.html"))
  .split(path.sep)
  .join("/");
/* 每次构建的唯一标记：给 data.js 加查询串，防止浏览器拿旧的索引数据 */
let BUILD_ID = String(Date.now());
const INITIAL_BUILD_ID = BUILD_ID; /* 正文里 md 链接先写这个，算完内容指纹后统一替换 */
const ASSET_VERSION = (() => {
  const files = [
    path.join(SHARED_DIR, "css", "notes.css"),
    path.join(SHARED_DIR, "js", "index.js"),
    path.join(SHARED_DIR, "js", "reader.js"),
    path.join(SHARED_DIR, "js", "paper.js"),
  ];
  let latest = 0;
  for (const file of files) {
    try {
      latest = Math.max(latest, fs.statSync(file).mtimeMs);
    } catch {
      /* 文件缺失时忽略 */
    }
  }
  return String(Math.floor(latest));
})();

/* 顶层分类 = DSH-woker 下的一级文件夹；每个科目各自的入口主页写在 配置.json 的 areas 里。
   顺序即目录页顺序，未列出的文件夹排在后面。 */
const AREAS = (CFG.areas || []).map((area) => ({
  name: area.name,
  label: area.label || area.name,
  home: area.home
    ? path.relative(OUTPUT_DIR, path.resolve(ROOT, area.home)).split(path.sep).join("/")
    : SITE_HOME,
}));
const AREA_ORDER = AREAS.map((area) => area.name);

/* 分类显示别名（可选）：配置.json 里 categoryAliases = { "构词": "构词法" }。
   只影响显示，不改文件夹名、不影响 slug。 */
const CATEGORY_ALIASES = CFG.categoryAliases || {};
const categoryLabelOf = (name) => CATEGORY_ALIASES[String(name || '')] || name;

const areaHome = (name) => (AREAS.find((area) => area.name === name) || {}).home || SITE_HOME;

const SUBJECTS = [
  {
    dir: ".",
    name: CFG.name || "专升本",
    kicker: CFG.kicker || "ZHUANSHENGBEN · NOTES",
    areas: AREAS,
    siteHome: SITE_HOME,
    description: CFG.description,
  },
];

/* 中文节次/次数转数字：第二 → 2，第十一 → 11。 */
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
const lessonRankOf = (text) => {
  const m = String(text || "").match(/第([零一二两三四五六七八九十]+)[节课次]/);
  return m ? cnNumber(m[1]) : 999;
};

/* --------------------------------------------------------------------------
   1. Markdown → HTML
   -------------------------------------------------------------------------- */

const escapeHtml = (text) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const CJK = /[\u3000-\u303f\u3400-\u4dbf\u4e00-\u9fff\uff00-\uffef]/;

const inline = (text) => {
  const codes = [];
  let s = text.replace(/`([^`]+)`/g, (_, code) => {
    codes.push(escapeHtml(code));
    return "\u0000" + (codes.length - 1) + "\u0000";
  });

  /* 公式先抽出来（$…$ 与 \(…\)/\[…\]），避免被转义或误伤成斜体 */
  const maths = [];
  s = s.replace(/\$\$[\s\S]+?\$\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\]|(?<!\\)\$[^$\n]+?(?<!\\)\$/g, (m) => {
    maths.push(m);
    return "\u0001" + (maths.length - 1) + "\u0001";
  });

  s = escapeHtml(s);

  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) => `<img src="${src}" alt="${alt}" loading="lazy">`);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
    const external = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href);
    const attrs = external ? ' target="_blank" rel="noopener"' : "";
    return `<a href="${href}"${attrs}>${label}</a>`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  s = s.replace(/~~([^~]+)~~/g, "<del>$1</del>");

  s = s.replace(/\u0000(\d+)\u0000/g, (_, index) => `<code>${codes[Number(index)]}</code>`);
  return s.replace(/\u0001(\d+)\u0001/g, (_, index) => escapeHtml(maths[Number(index)]));
};

/* 表格行按 | 切；代码/公式里的 | 与转义 \| 不切（2026-12-15 从归档侧搬来） */
const splitTableRow = (row) => {
  let s = String(row).trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|")) s = s.slice(0, -1);
  const codeMasks = [];
  const mathMasks = [];
  s = s.replace(/`[^`]*`/g, (m) => {
    codeMasks.push(m);
    return "\u0004" + (codeMasks.length - 1) + "\u0004";
  });
  s = s.replace(/\$\$[\s\S]+?\$\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\]|(?<!\\)\$[^$\n]+?(?<!\\)\$/g, (m) => {
    mathMasks.push(m);
    return "\u0002" + (mathMasks.length - 1) + "\u0002";
  });
  s = s.replace(/\\\|/g, "\u0003");
  return s
    .split("|")
    .map((cell) =>
      cell
        .replace(/\u0003/g, "|")
        // 表格内代码 span 里的 \| 也要还原成 |（GFM 语义）；公式里的 \| 是 LaTeX 范数，不能动
        .replace(/\u0004(\d+)\u0004/g, (_, index) => codeMasks[Number(index)].replace(/\\\|/g, "|"))
        .replace(/\u0002(\d+)\u0002/g, (_, index) => mathMasks[Number(index)])
        .trim()
    );
};

const stripInline = (text) =>
  text
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/~~([^~]+)~~/g, "$1")
    .trim();

const joinLines = (parts) => {
  let out = "";
  for (const part of parts) {
    if (!part) continue;
    if (!out) {
      out = part;
      continue;
    }
    const last = out.slice(-1);
    const first = part.slice(0, 1);
    /* 中文之间不插空格；涉及公式 $ 时补一个空格，避免“例如lim”糊在一起 */
    const addSpace = CJK.test(last) || CJK.test(first) ? first === "$" || last === "$" : true;
    out += addSpace ? " " + part : part;
  }
  return out;
};

const LIST_RE = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;

const parseList = (lines) => {
  const items = [];
  for (const raw of lines) {
    const match = LIST_RE.exec(raw);
    if (!match) {
      if (items.length) items[items.length - 1].text += " " + raw.trim();
      continue;
    }
    const indent = match[1].replace(/\t/g, "  ").length;
    let text = match[3].trim();
    const task = /^\[([ xX])\]\s*(.*)$/.exec(text);
    if (task) text = task[2];
    items.push({
      level: Math.max(0, Math.floor(indent / 2)),
      ordered: /\d/.test(match[2]),
      text,
      task: Boolean(task),
      checked: Boolean(task) && task[1].toLowerCase() === "x",
    });
  }

  const root = { children: [] };
  const stack = [{ level: -1, container: root }];

  for (const item of items) {
    while (stack.length > 1 && stack[stack.length - 1].level >= item.level) stack.pop();
    const parent = stack[stack.length - 1];

    let list = parent.container.children[parent.container.children.length - 1];
    if (!list || list.type !== "list" || list.ordered !== item.ordered) {
      list = { type: "list", ordered: item.ordered, children: [] };
      parent.container.children.push(list);
    }

    const node = {
      type: "item",
      children: [],
      text: item.text,
      task: item.task,
      checked: item.checked,
    };
    list.children.push(node);
    stack.push({ level: item.level, container: node });
  }

  const renderNode = (node) => {
    if (node.type === "list") {
      const tag = node.ordered ? "ol" : "ul";
      const inner = node.children.map(renderNode).join("");
      return `<${tag}>${inner}</${tag}>`;
    }
    const nested = node.children.map(renderNode).join("");
    if (node.task) {
      const box = `<span class="task-box${node.checked ? " is-checked" : ""}" aria-hidden="true"></span>`;
      return `<li class="task">${box}<span class="task-text">${inline(node.text)}</span>${nested}</li>`;
    }
    return `<li>${inline(node.text)}${nested}</li>`;
  };

  return root.children.map(renderNode).join("");
};

/* --------------------------------------------------------------------------
   公式规范化：把各种非常规写法统一成 KaTeX 能直接渲染的形式
   （假乘方符号、全角标点、Unicode 运算符、\(...\) 定界符、单行 $$ 块等）
   -------------------------------------------------------------------------- */
const MATH_CHAR_ALIASES = {
  "＾": "^", "︿": "^", "ˆ": "^", "⌃": "^", "˄": "^", "ᵔ": "^",
  "∧": "^", "⋀": "^", "⋏": "^", "Λ": "^", "＿": "_",
  "′": "'", "″": "''",
  "—": "-", "–": "-", "−": "-", "－": "-",
  "×": "\\times ", "÷": "\\div ", "·": "\\cdot ", "±": "\\pm ",
  "≤": "\\le ", "≥": "\\ge ", "≠": "\\ne ", "≈": "\\approx ",
  "∞": "\\infty ", "→": "\\to ", "⇒": "\\Rightarrow ",
  "∫": "\\int ", "∑": "\\sum ", "√": "\\sqrt ",
  "１": "1", "２": "2", "３": "3", "４": "4", "５": "5",
  "６": "6", "７": "7", "８": "8", "９": "9", "０": "0",
  "＋": "+", "＝": "=", "／": "/",
};

const MATH_EDGE_PUNCT = "：，；！？。、（）";

const normalizeMathBody = (body) => {
  let s = String(body || "");
  // \text{…} 里的中文原样保留
  const parts = s.split(/(\\text\{[^}]*\})/);
  for (let i = 0; i < parts.length; i += 2) {
    let seg = parts[i];
    for (const [bad, good] of Object.entries(MATH_CHAR_ALIASES)) {
      if (seg.includes(bad)) seg = seg.split(bad).join(good);
    }
    // ^' 不是合法 TeX
    seg = seg.replace(/\^('+)/g, (_, p) => "^{" + "\\prime".repeat(p.length) + "}");
    // 裸中文包进 \text{}
    seg = seg.replace(/[\u4e00-\u9fff]+/g, (m) => "\\text{" + m + "}");
    parts[i] = seg;
  }
  s = parts.join("");
  return s
    .replace(/：/g, ":").replace(/，/g, ", ").replace(/；/g, "; ")
    .replace(/！/g, "!").replace(/？/g, "?").replace(/。/g, ".");
};

const normalizeMathInMarkdown = (markdown) => {
  let text = String(markdown || "").replace(/\r\n?/g, "\n");
  // 2026-12-15：代码围栏与行内代码里的 $ 不参与公式归一化（否则 \、\$.ajax 会被转义）
  const codeMasks = [];
  text = text.replace(/(^|\n)(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n\2[^\n]*(?=\n|$)/g, (m) => { codeMasks.push(m); return "\u0000C" + (codeMasks.length - 1) + "\u0000"; });
  text = text.replace(/`[^`\n]+`/g, (m) => { codeMasks.push(m); return "\u0000C" + (codeMasks.length - 1) + "\u0000"; });


  // 2) 先把块级 $$…$$ 整段抽出，用占位符保护，避免和行内公式互相干扰
  const blocks = [];
  text = text.replace(/\$\$([\s\S]*?)\$\$/g, (_, body) => {
    const inner = normalizeMathBody(body.trim());
    if (!inner) return "";
    blocks.push(inner);
    return "\u0000B" + (blocks.length - 1) + "\u0000";
  });

  // 3) 行内 $…$：首尾全角标点移到公式外，内部规范化
  text = text.replace(/(?<!\\)\$(?!\$)([^$\n]+?)(?<!\\)\$(?!\$)/g, (_, body) => {
    let inner = String(body || "");
    let lead = "";
    let trail = "";
    while (inner && MATH_EDGE_PUNCT.includes(inner[0])) {
      lead += inner[0];
      inner = inner.slice(1);
    }
    while (inner && MATH_EDGE_PUNCT.includes(inner[inner.length - 1])) {
      trail = inner[inner.length - 1] + trail;
      inner = inner.slice(0, -1);
    }
    inner = inner.trim();
    if (!inner) return lead + trail;
    return lead + "$" + normalizeMathBody(inner) + "$" + trail;
  });

  // 4) 兜底：某行行内 $ 落单就整行转义（此时文本里已无 $$）
  text = text
    .split("\n")
    .map((line) => {
      const singles = line.match(/(?<!\\)\$(?!\$)/g) || [];
      return singles.length % 2 === 1 ? line.replace(/(?<!\\)\$(?!\$)/g, () => "\\$") : line;
    })
    .join("\n");

  // 5) 还原块级公式：统一成独占三行的写法
  return text.replace(/\u0000B(\d+)\u0000/g, (_, index) => "\n$$\n" + blocks[Number(index)] + "\n$$\n").replace(/\u0000C(\d+)\u0000/g, (_, index) => codeMasks[Number(index)]);
};

const renderMarkdown = (markdown, options = {}) => {
  const lines = normalizeMathInMarkdown(markdown).split("\n");
  const html = [];
  const toc = [];
  let title = "";
  let headingIndex = 0;
  let i = 0;

  const isTableStart = (index) =>
    lines[index].includes("|") &&
    index + 1 < lines.length &&
    /^\s*\|?\s*:?-{2,}[-\s|:]*$/.test(lines[index + 1] || "");

  while (i < lines.length) {
    const line = lines[i];

    if (/^\s*$/.test(line)) {
      i += 1;
      continue;
    }

    /* 代码块 */
    const fence = /^```\s*([^\s`]*)\s*$/.exec(line);
    if (fence) {
      const lang = fence[1];
      const buffer = [];
      i += 1;
      while (i < lines.length && !/^```/.test(lines[i])) {
        buffer.push(lines[i]);
        i += 1;
      }
      i += 1;
      const cls = lang ? ` class="language-${lang}"` : "";
      html.push(`<pre><code${cls}>${escapeHtml(buffer.join("\n"))}</code></pre>`);
      continue;
    }

    /* 标题 */
    const heading = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      const text = heading[2];
      const plain = stripInline(text);

      if (level === 1 && !title) {
        title = plain;
        i += 1;
        continue;
      }

      /* 跳过文内自带的「目录」清单：阅读页左侧已有导航，避免重复 */
      if (level === 2 && /^目\s*录$/.test(plain)) {
        i += 1;
        while (i < lines.length && !/^#{1,6}\s/.test(lines[i])) i += 1;
        continue;
      }

      if (level === 1) {
        /* 第一个 H1 是文档标题（已在 doc-head 显示）；后面的一级标题按章节进目录 */
        headingIndex += 1;
        const id = `sec-${headingIndex}`;
        toc.push({ id, text: plain, level: 1 });
        html.push(`<h1 id="${id}">${inline(text)}</h1>`);
      } else if (level === 2 || level === 3) {
        headingIndex += 1;
        const id = `sec-${headingIndex}`;
        toc.push({ id, text: plain, level });
        html.push(`<h${level} id="${id}">${inline(text)}</h${level}>`);
      } else {
        html.push(`<h${level}>${inline(text)}</h${level}>`);
      }
      i += 1;
      continue;
    }

    /* 分隔线 */
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      html.push("<hr>");
      i += 1;
      continue;
    }

    /* 独立公式 $$ ... $$：整块原样保留，交给 KaTeX */
    if (/^\s*\$\$/.test(line)) {
      const buffer = [lines[i].trim()];
      i += 1;
      while (i < lines.length) {
        const isClose = /^\s*\$\$/.test(lines[i]);
        buffer.push(lines[i]);
        i += 1;
        if (isClose) break;
      }
      html.push(`<div class="math-display">\n${buffer.join("\n")}\n</div>`);
      continue;
    }

    /* 引用块 */
    if (/^\s*>/.test(line)) {
      const buffer = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) {
        buffer.push(lines[i].replace(/^\s*>\s?/, ""));
        i += 1;
      }
      const inner = renderMarkdown(buffer.join("\n"), { softBreak: true }).html;
      html.push(`<blockquote>${inner}</blockquote>`);
      continue;
    }

    /* 表格 */
    if (isTableStart(i)) {
      const readRow = (row) => splitTableRow(row);

      const head = readRow(lines[i]);
      i += 2;
      const body = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
        body.push(readRow(lines[i]));
        i += 1;
      }

      const thead = head.map((cell) => `<th>${inline(cell)}</th>`).join("");
      const tbody = body
        .map((row) => `<tr>${row.map((cell) => `<td>${inline(cell)}</td>`).join("")}</tr>`)
        .join("");
      html.push(`<table><thead><tr>${thead}</tr></thead><tbody>${tbody}</tbody></table>`);
      continue;
    }

    /* 列表 */
    if (LIST_RE.test(line)) {
      const buffer = [];
      while (i < lines.length && (LIST_RE.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && lines[i].trim()))) {
        buffer.push(lines[i]);
        i += 1;
      }
      html.push(parseList(buffer));
      continue;
    }

    /* 段落 */
    const buffer = [];
    while (
      i < lines.length &&
      !/^\s*$/.test(lines[i]) &&
      !/^#{1,6}\s/.test(lines[i]) &&
      !/^\s*>/.test(lines[i]) &&
      !/^```/.test(lines[i]) &&
      !/^\s*\$\$/.test(lines[i]) &&
      !LIST_RE.test(lines[i]) &&
      !/^\s*([-*_])(\s*\1){2,}\s*$/.test(lines[i])
    ) {
      buffer.push(lines[i]);
      i += 1;
    }
    html.push(`<p>${options.softBreak
      ? buffer.map((part) => inline(part.trim())).filter(Boolean).join("<br>")
      : inline(joinLines(buffer))}</p>`);
  }

  return { html: html.join("\n"), toc, title };
};

/* --------------------------------------------------------------------------
   2. 扫描文件
   -------------------------------------------------------------------------- */

const EXCLUDES = new Set((CFG.exclude || []).map((name) => String(name)));
const walk = (dir, base = dir, list = []) => {
  if (!fs.existsSync(dir)) return list;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (EXCLUDES.has(entry.name)) continue;
      walk(full, base, list);
    } else if (/\.(md|sql)$/i.test(entry.name) && !EXCLUDES.has(entry.name)) {
      list.push(path.relative(base, full));
    }
  }
  return list;
};

const areaRank = (name) => {
  const index = AREA_ORDER.indexOf(name);
  return index === -1 ? AREA_ORDER.length : index;
};

/* 内层分组顺序：配置里写了就按写的顺序（语法 → 后缀 → 词根 → 构词），没写的排后面 */
const GROUP_ORDER = (CFG.groupOrder || []).map(String);
const groupRank = (name) => {
  const index = GROUP_ORDER.indexOf(String(name || ""));
  return index === -1 ? GROUP_ORDER.length : index;
};

/* 把相对路径翻译成：
   area     —— 顶层分类（英语 / 数学 / 信息技术 / 政治，就是 DSH-woker 下的一级文件夹）
   category —— 内层文件夹名（一节课 / 一次作业；直接放在顶层文件夹里的文件用它本身）
   short    —— 去卡片标签用的短名（去掉「——副标题」） */
const describePath = (relative) => {
  const parts = relative.split(path.sep);
  const area = parts[0] || "未分类";
  const category = parts.length > 2 ? (parts[1] || area) : area;
  return { area, category, short: category.split("——")[0] };
};

const summarize = (markdown) => {
  const lines = markdown.split(/\r?\n/);
  for (const line of lines) {
    const text = line.trim();
    if (!text) continue;
    if (/^#/.test(text)) continue;
    if (/^[-*+]\s/.test(text)) continue;
    if (/^\d+[.)]\s/.test(text)) continue;
    if (/^```/.test(text)) continue;
    const cleaned = stripInline(text.replace(/^>\s?/, ""));
    if (cleaned.length < 6) continue;
    return cleaned.length > 96 ? cleaned.slice(0, 96) + "…" : cleaned;
  }
  return "";
};

/* 生成的 HTML 都放在 DSH-woker/html/ 根下；把 Markdown 里相对源文件的
   图片/附件路径重写成“从 html 目录到源目录”的相对路径。
   指向 .md/.sql 的链接改写成阅读页 view.html#doc=…，不直接打开源文件。 */
const rebaseHtml = (html, sourceDir, assetSlug = "") => html.replace(/\b(src|href)="([^"]+)"/g, (whole, attr, url) => {
  if (!url || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\/)/i.test(url)) return whole;
  const hashAt = url.indexOf("#");
  const suffix = hashAt >= 0 ? url.slice(hashAt) : "";
  const clean = hashAt >= 0 ? url.slice(0, hashAt) : url;

  let decoded = clean;
  try { decoded = decodeURIComponent(clean); } catch (error) { /* 保持原样 */ }

  /* 图片/附件约定：放在 <科目>/<细分类>/assets/ 下，md 里写 assets/xxx.png。
     构建时复制到 html/assets/<slug>/，阅读页在 html/YYYY/MM/DD/ 下退三级引用。 */
  const assetMatch = /^\.?\/?assets\/(.+)$/.exec(decoded);
  if (assetMatch && assetSlug) {
    return `${attr}="../../../assets/${assetSlug}/${assetMatch[1]}${suffix}"`;
  }

  const target = path.resolve(sourceDir, decoded);
  const rootRelative = path.relative(ROOT, target).split(path.sep).join("/");
  const docSlug = rootRelative.replace(/\.(md|sql)$/i, "");

  /* 指向 .md/.sql 的链接改成站内阅读页 view.html（reader.js 按 #doc= 渲染）。
     正文页在 html/YYYY/MM/DD/ 下，往上退三级回到 html/view.html。 */
  if (attr === "href" && /\.(md|sql)$/i.test(decoded)) {
    return `href="../../../view.html?v=${BUILD_ID}#doc=${encodeURIComponent(docSlug)}"`;
  }

  let relative;
  try {
    relative = path.relative(OUTPUT_DIR, target).split(path.sep).join("/");
  } catch {
    return whole;
  }
  return `${attr}="${relative}${suffix}"`;
});

/* 代码块里的注释单独上色：不改原文，只在渲染后的 code 内包一层 span。 */
const highlightCodeComments = (html) => html.replace(/(<pre><code\b[^>]*>)([\s\S]*?)(<\/code><\/pre>)/g, (whole, open, body, close) => {
  const lines = body.split("\n").map((line) => {
    const trimmed = line.trimStart();
    if (trimmed.startsWith("*") || trimmed.startsWith("*/")) {
      const at = line.indexOf(trimmed);
      return line.slice(0, at) + `<span class="code-comment">${line.slice(at)}</span>`;
    }
    const blockAt = line.indexOf("/*");
    if (blockAt >= 0) {
      const end = line.indexOf("*/", blockAt + 2);
      if (end >= 0) {
        return line.slice(0, blockAt)
          + `<span class="code-comment">${line.slice(blockAt, end + 2)}</span>`
          + line.slice(end + 2);
      }
      return line.slice(0, blockAt) + `<span class="code-comment">${line.slice(blockAt)}</span>`;
    }
    let cut = -1;
    for (let i = 0; i < line.length - 1; i += 1) {
      if (line[i] === ":" && line[i + 1] === "/") continue;
      if (line[i] === "/" && line[i + 1] === "/") { cut = i; break; }
    }
    if (cut < 0) return line;
    return line.slice(0, cut) + `<span class="code-comment">${line.slice(cut)}</span>`;
  });
  return open + lines.join("\n") + close;
});

const SQL_KEYWORDS = new Set("select from where group by having order limit offset insert into values update set delete create table alter drop truncate database index view partition primary key foreign references unique not null default auto_increment check constraint join inner left right full outer cross on as and or in like between is exists union all distinct case when then else end asc desc show use describe explain begin commit rollback transaction start grant revoke if".split(/\s+/));
const SQL_FUNCTIONS = new Set("count sum avg min max round concat length substr substring trim upper lower now date year month day coalesce ifnull nullif cast convert group_concat row_number over dense_rank rank lag lead".split(/\s+/));
const escapeSql = (value) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const sqlLine = (line, state) => {
  let out = "";
  let i = 0;
  while (i < line.length) {
    if (state.block) {
      const end = line.indexOf("*/", i);
      if (end < 0) return out + `<span class="sql-comment">${escapeSql(line.slice(i))}</span>`;
      out += `<span class="sql-comment">${escapeSql(line.slice(i, end + 2))}</span>`;
      i = end + 2; state.block = false; continue;
    }
    if (line.startsWith("/*", i)) { state.block = true; continue; }
    if (line.startsWith("--", i) || line[i] === "#") return out + `<span class="sql-comment">${escapeSql(line.slice(i))}</span>`;
    const ch = line[i];
    if (ch === "'" || ch === '"' || ch === "`") {
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === "\\" && j + 1 < line.length) { j += 2; continue; }
        if (line[j] === ch) { j += 1; break; }
        j += 1;
      }
      out += `<span class="sql-string">${escapeSql(line.slice(i, j))}</span>`; i = j; continue;
    }
    if (/\d/.test(ch)) {
      const m = line.slice(i).match(/^\d+(?:\.\d+)?/);
      out += `<span class="sql-number">${escapeSql(m[0])}</span>`; i += m[0].length; continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      const m = line.slice(i).match(/^[A-Za-z_][A-Za-z0-9_$]*/);
      const word = m[0], lower = word.toLowerCase();
      if (SQL_KEYWORDS.has(lower)) out += `<span class="sql-keyword">${escapeSql(word)}</span>`;
      else if (SQL_FUNCTIONS.has(lower)) out += `<span class="sql-function">${escapeSql(word)}</span>`;
      else out += `<span class="sql-ident">${escapeSql(word)}</span>`;
      i += word.length; continue;
    }
    if (/[=<>!+\-*/%|&^~]/.test(ch)) { out += `<span class="sql-operator">${escapeSql(ch)}</span>`; i += 1; continue; }
    out += escapeSql(ch); i += 1;
  }
  return out;
};
const renderSql = (sql) => {
  const state = { block: false };
  return `<pre class="node-sql"><code>${sql.replace(/\r\n/g, "\n").split("\n").map((line) => sqlLine(line, state)).join("\n")}</code></pre>`;
};
const sqlSummary = (sql) => {
  const lines = sql.replace(/\r\n/g, "\n").split("\n").map((x) => x.trim()).filter(Boolean);
  for (const line of lines) {
    if (line.startsWith("--") || line.startsWith("#")) {
      const text = line.replace(/^--\s?|^#\s?/g, "").trim();
      if (text.length >= 4) return text.length > 96 ? text.slice(0, 96) + "…" : text;
    }
  }
  return lines.find((line) => !line.startsWith("/*") && !line.startsWith("*") && !line.startsWith("*/")) || "SQL 文件";
};

/* 可选 frontmatter：首行 --- 包起来的键值对。
   支持 title / summary / date / tags / order，其余键忽略。
   没有 frontmatter 时原样返回，行为与以前一致。 */
const parseFrontmatter = (raw) => {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw);
  if (!m) return { meta: {}, body: raw };
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    const mm = /^([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(line.trim());
    if (mm) meta[mm[1].toLowerCase()] = mm[2].replace(/^["']|["']$/g, '').trim();
  }
  return { meta, body: raw.slice(m[0].length) };
};

const collectSubject = (subject) => {
  const dir = path.join(ROOT, subject.dir);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const files = walk(dir)
    /* 根目录的 md 不归档：只收「顶层文件夹/…」里的笔记 */
    .filter((relative) => relative.includes(path.sep));

  const docs = files.map((relative) => {
    const full = path.join(dir, relative);
    const rawText = fs.readFileSync(full, "utf8").replace(/^\uFEFF/, "");
    const isSql = /\.sql$/i.test(relative);
    const { meta, body } = isSql ? { meta: {}, body: rawText } : parseFrontmatter(rawText);
    const { area, category, short } = describePath(relative);
    const slug = relative.replace(/\\/g, "/").replace(/\.(md|sql)$/i, "");
    const stat = fs.statSync(full);
    const rendered = isSql
      ? { html: renderSql(rawText), toc: [], title: path.basename(relative, ".sql"), summary: sqlSummary(rawText) }
      : (() => { const r = renderMarkdown(body); return { ...r, summary: summarize(body) }; })();
    const manualOrder = meta.order !== undefined && meta.order !== "" ? Number(meta.order) : NaN;

    return {
      slug,
      source: relative.split(path.sep).join("/"),
      title: meta.title || rendered.title || path.basename(relative, path.extname(relative)),
      area,
      category,
      categoryLabel: categoryLabelOf(category),
      short,
      summary: meta.summary || rendered.summary,
      tags: meta.tags ? String(meta.tags).split(/[,，\s]+/).filter(Boolean) : [],
      manualOrder,
      docDate: meta.date || "",
      html: isSql
        ? rendered.html
        : rebaseHtml(highlightCodeComments(rendered.html), path.dirname(full), path.dirname(relative).split(path.sep).join("/")),
      toc: rendered.toc,
      chars: body.replace(/\s/g, "").length,
      updated: stat.mtime.toISOString().slice(0, 10),
      mtime: stat.mtime.toISOString(),
      birthtime: stat.birthtime ? stat.birthtime.toISOString() : "",
      hash: crypto.createHash("sha256").update(rawText, "utf8").digest("hex"),
      kind: isSql ? "SQL" : "笔记",
      order: 0,
    };
  });

  docs.sort((a, b) => {
    // 总览永远第一页；否则课堂会按标题字典序把“第八节课”排到最前。
    if (a.slug === "README-板块总览" || b.slug === "README-板块总览") {
      return a.slug === "README-板块总览" ? -1 : 1;
    }
    const rank = areaRank(a.area) - areaRank(b.area);
    if (rank !== 0) return rank;
    const group = groupRank(a.category) - groupRank(b.category);
    if (group !== 0) return group;
    const na = lessonRankOf(a.category);
    const nb = lessonRankOf(b.category);
    if (na !== nb) return na - nb;
    if (a.category !== b.category) return a.category.localeCompare(b.category, "zh-CN");
    /* 同分类内：写了 order 的按 order 先排，没写的排后面按标题 */
    const ao = Number.isFinite(a.manualOrder) ? a.manualOrder : Infinity;
    const bo = Number.isFinite(b.manualOrder) ? b.manualOrder : Infinity;
    if (ao !== bo) return ao - bo;
    return a.title.localeCompare(b.title, "zh-CN");
  });

  docs.forEach((doc, index) => {
    doc.order = index;
  });

  return docs;
};

/* 从同一份已过 exclude 的 docs 的 source 派生「真实目录树」。
   只建包含笔记的目录，不新 readdir、不建空目录；docs 存 data.docs 的下标，不复制正文。
   顶层沿用 AREA_ORDER；二级及更深层沿用本店的 groupOrder → 课次 → 中文自然序。
   文件仍按 data.docs 原有顺序（旧「全部文档」的 order/manualOrder/标题 排序）。 */
const TREE_COLLATOR = new Intl.Collator("zh-Hans-CN", { numeric: true, sensitivity: "base" });
const buildFolderTree = (docs) => {
  const root = { name: "", path: "", folders: [], docs: [] };
  docs.forEach((doc, index) => {
    const parts = String(doc.source || "").replace(/\\/g, "/").split("/").filter(Boolean);
    parts.pop();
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
  const sortNode = (node, depth) => {
    node.folders.sort((a, b) => {
      if (depth === 0) return areaRank(a.name) - areaRank(b.name) || TREE_COLLATOR.compare(a.name, b.name);
      const group = groupRank(a.name) - groupRank(b.name);
      if (group !== 0) return group;
      const lesson = lessonRankOf(a.name) - lessonRankOf(b.name);
      if (lesson !== 0) return lesson;
      return TREE_COLLATOR.compare(a.name, b.name);
    });
    node.folders.forEach((child) => sortNode(child, depth + 1));
  };
  sortNode(root, 0);
  return root;
};

/* --------------------------------------------------------------------------
   3. 页面模板
   -------------------------------------------------------------------------- */

const now = () => {
  const date = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const head = (title, extra = "") => `<!DOCTYPE html>
<html lang="zh-CN" data-theme="light" data-size="m">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Cache-Control" content="no-cache, no-store, must-revalidate">
<meta name="theme-color" content="#425fe8">
<title>${title}</title>
<link rel="stylesheet" href="../共享配置/vendor/katex/katex.min.css?v=${ASSET_VERSION}">
<link rel="stylesheet" href="../共享配置/css/notes.css?v=${ASSET_VERSION}">
${extra}<script src="../共享配置/js/paper.js?v=${ASSET_VERSION}" defer></script></head>`;

const buildIndex = (subject, docs, version) => `${head(`${subject.name} · DSH 笔记`)}
<body class="index-page" data-view="folders">
<div class="index-shell">
  <header class="hero">
    <div class="hero-nav">
      <a class="hero-back" href="${subject.siteHome}">⌂ 网站主页</a>
${CATALOG_ACTIVE ? `      <a class="hero-back hero-catalog" href="view.html?v=${BUILD_ID}#doc=${encodeURIComponent(CATALOG_ACTIVE)}">▤ 总目录</a>` : ""}
${subject.areas
  .map((area) => `      <a class="hero-back" href="${area.home}">← ${area.label}主页</a>`)
  .join("\n")}
    </div>
    <span class="hero-kicker">${subject.kicker}</span>
    <h1 id="hero-title">${subject.name}</h1>
    <p id="hero-desc">${subject.description}</p>
    <div class="hero-stats" id="hero-stats">
      <div class="stat"><strong>${docs.length}</strong><span>篇笔记</span></div>
      <div class="stat"><strong>${version}</strong><span>内容版本</span></div>
    </div>
  </header>

  <section class="toolbar" aria-label="搜索与筛选">
    <div class="browse-tabs" role="group" aria-label="浏览方式">
      <a class="browse-tab" id="tabFolders" href="index.html#dir=" aria-current="page">文件夹</a>
      <a class="browse-tab" id="tabAll" href="#all">全部文档</a>
    </div>
    <label class="search-box" for="q">
      <span aria-hidden="true">⌕</span>
      <input id="q" type="search" autocomplete="off" placeholder="搜索标题、摘要、日期、分组…" aria-label="搜索笔记">
      <kbd>/</kbd>
    </label>
    <div class="chips" id="chips" role="group" aria-label="按区块筛选"></div>
    <button class="icon-btn" id="theme" type="button" aria-label="切换深色模式">☾</button>
  </section>

  <section class="filters" aria-label="筛选、排序与跳转">
    <label class="select-box">类型
      <select id="typeFilter">
        <option value="all">全部</option>
        <option value="笔记">笔记</option>
        <option value="SQL">SQL</option>
      </select>
    </label>
    <div class="date-filter" id="dateFilter">
      <span>日期</span>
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
    <span class="result-info" id="resultInfo" aria-live="polite"></span>
  </section>

  <p class="search-hint">
    多个关键词用空格（全部满足）；可用
    <code>date:2026-11-16</code>、<code>cat:语法</code>、<code>area:英语</code>、<code>title:词根</code>，
    也可用 <code>-关键词</code> 排除。
  </p>

  <button class="today-banner" id="todayBanner" type="button" hidden></button>

  <section class="folder-view" id="folderView" aria-labelledby="folderTitle">
    <div class="folder-tools">
      <a class="folder-up" id="folderUp" href="#dir=">← 上一级</a>
      <nav class="folder-breadcrumb" id="folderBreadcrumb" aria-label="当前文件夹路径"></nav>
    </div>
    <div class="folder-head">
      <h2 class="folder-title" id="folderTitle" tabindex="-1">根目录</h2>
      <span class="folder-info" id="folderInfo" role="status" aria-live="polite"></span>
    </div>
    <div class="folder-grid" id="folderGrid"></div>
  </section>

  <main id="groups"></main>

  <div class="empty" id="empty">
    <strong>没有找到匹配内容</strong>
    <span>换个关键词，或点“重置筛选”清除筛选。</span>
  </div>
</div>

<button class="back-top" type="button" aria-label="返回顶部">↑</button>
<footer class="page-footer">
  <span>专升本 · 笔记站</span>
  <span>生成版本 ${version}</span>
</footer>

<script src="./data.js?v=${BUILD_ID}-${ASSET_VERSION}"></script>
<script src="../共享配置/js/index.js?v=${ASSET_VERSION}"></script>
</body>
</html>
`;

const buildView = (subject) => `${head(`阅读 · ${subject.name} · DSH 笔记`)}
<body class="reader-page">
<div class="progress" aria-hidden="true"><span></span></div>

<header class="topbar">
  <span class="topbar-title" id="bar-title">${subject.name}笔记</span>
  <div class="topbar-actions">
    <a class="icon-btn" id="back-to-directory" href="index.html?v=${BUILD_ID}#all" title="返回笔记目录">← 目录</a>
    <a class="icon-btn" id="subject-home" href="${subject.siteHome}" title="返回科目主页" hidden>← 科目主页</a>
    <a class="icon-btn" href="${subject.siteHome}" title="返回网站主页">⌂ 主页</a>
    <button class="icon-btn" id="toc-toggle" type="button" aria-label="展开页内目录">页内</button>
    <button class="icon-btn" id="font" type="button" aria-label="切换字号">AM</button>
    <button class="icon-btn" id="print" type="button" aria-label="打印">打印</button>
    <button class="icon-btn" id="theme" type="button" aria-label="切换深色模式">☾</button>
  </div>
</header>

<main class="reader-shell">
  <aside class="toc" id="toc-panel">
    <p class="toc-title">本页目录</p>
    <nav id="toc" aria-label="页内导航"></nav>
  </aside>

  <div class="doc-wrap">
    <header class="doc-head">
      <span class="card-tag" id="doc-cat">笔记</span>
      <h1 id="doc-title">加载中…</h1>
      <div class="doc-meta" id="doc-meta"></div>
    </header>
    <article class="doc" id="doc"></article>
    <nav class="pager" id="pager" aria-label="上下一篇"></nav>
  </div>
</main>

<button class="back-top" type="button" aria-label="返回顶部">↑</button>
<footer class="page-footer">
  <span>专升本 · 笔记站</span>
  <span>← → 翻页 · Esc 返回目录</span>
</footer>

<script src="./data.js?v=${BUILD_ID}-${ASSET_VERSION}"></script>
<script>window.MathJax = { tex: { inlineMath: [['\\\\(', '\\\\)']], displayMath: [['\\\\[', '\\\\]']], processEscapes: true }, options: { skipHtmlTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'option', 'math', 'annotation', 'annotation-xml', 'mjx-container'] }, chtml: { scale: 1.0 } };</script>
<script src="../共享配置/vendor/mathjax/es5/tex-chtml-full.js?v=${ASSET_VERSION}"></script>
<script src="../共享配置/vendor/katex/katex.min.js?v=${ASSET_VERSION}"></script>
<script src="../共享配置/vendor/katex/auto-render.min.js?v=${ASSET_VERSION}"></script>
<script src="../共享配置/js/reader.js?v=${ASSET_VERSION}"></script>
</body>
</html>
`;

/* --------------------------------------------------------------------------
   4. 主流程
   -------------------------------------------------------------------------- */

/* 内容没变就不写：保住生成物原 mtime，连续构建不刷新时间 */
const writeIfChanged = (target, content) => {
  try {
    if (fs.existsSync(target) && fs.readFileSync(target, "utf8") === content) return false;
  } catch { /* 读不到就当要写 */ }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content, "utf8");
  return true;
};

const generatedAt = now();
fs.mkdirSync(OUTPUT_DIR, { recursive: true });
const contentDir = path.join(OUTPUT_DIR, "content");
fs.mkdirSync(contentDir, { recursive: true });

/* 清理上一轮生成物，不碰用户放进去的其他文件 */
for (const name of fs.readdirSync(contentDir)) {
  if (name.endsWith(".js")) fs.unlinkSync(path.join(contentDir, name));
}
for (const name of fs.readdirSync(OUTPUT_DIR)) {
  if (/^(?:doc-[a-f0-9]+\.html|index\.html|view\.html|data\.json|data\.js)$/i.test(name)) {
    fs.unlinkSync(path.join(OUTPUT_DIR, name));
  }
}

const subject = SUBJECTS[0];
const docs = collectSubject(subject);

/* 复制各细分类的 assets/ 到 html/assets/<slug>/ */
const copyAssets = (docs) => {
  const copied = [];
  const seen = new Set();
  for (const doc of docs) {
    const categoryDir = path.dirname(doc.source).split(path.sep).join("/");
    if (seen.has(categoryDir)) continue;
    seen.add(categoryDir);
    const dir = path.join(ROOT, categoryDir);
    const assetDir = path.join(dir, "assets");
    if (!fs.existsSync(assetDir)) continue;
    const destDir = path.join(OUTPUT_DIR, "assets", categoryDir);
    const stack = [""];
    while (stack.length) {
      const rel = stack.pop();
      for (const entry of fs.readdirSync(path.join(assetDir, rel), { withFileTypes: true })) {
        const relPath = path.join(rel, entry.name);
        if (entry.isDirectory()) { stack.push(relPath); continue; }
        const to = path.join(destDir, relPath);
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.copyFileSync(path.join(assetDir, relPath), to);
        copied.push(path.relative(ROOT, to).split(path.sep).join("/"));
      }
    }
  }
  return copied;
};
const copiedAssets = copyAssets(docs);

/* 清理过期资源目录：源笔记删了，html/assets/<slug>/ 也跟着删 */
const pruneAssets = (docs) => {
  const dir = path.join(OUTPUT_DIR, "assets");
  if (!fs.existsSync(dir)) return 0;
  const keep = new Set(docs.map((doc) => path.dirname(doc.source).split(path.sep).join("/")));
  /* slug 带斜杠（数学/三角函数/xxx），只能按相对路径判断；只看第一层会把 数学/ 整棵删掉 */
  const isKept = (rel) => keep.has(rel) || [...keep].some((slug) => slug.startsWith(rel + "/"));
  let removed = 0;
  const walk = (abs, rel) => {
    for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const childRel = rel ? rel + "/" + entry.name : entry.name;
      const childAbs = path.join(abs, entry.name);
      if (isKept(childRel)) { walk(childAbs, childRel); continue; }
      fs.rmSync(childAbs, { recursive: true, force: true });
      removed += 1;
    }
  };
  walk(dir, "");
  try {
    if (fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
  } catch { /* 忽略 */ }
  return removed;
};
const prunedAssets = pruneAssets(docs);
docs.forEach((doc, index) => { doc.order = index; });

/* 总目录（可选）：根目录的「总目录.md」由内容侧维护，构建时当成一篇特殊笔记收录，
   并在目录页顶部给它一个跳转入口。文件不存在就什么都不做。 */
const CATALOG_FILE = CFG.catalog || "总目录.md";
const CATALOG_SLUG = CATALOG_FILE.replace(/\.md$/i, "");
const collectCatalog = () => {
  const full = path.join(ROOT, CATALOG_FILE);
  if (!fs.existsSync(full)) return null;
  const rawText = fs.readFileSync(full, "utf8");
  const { meta, body } = parseFrontmatter(rawText);
  const stat = fs.statSync(full);
  const rendered = renderMarkdown(body);
  /* 统计总目录里的 md 链接，指向不存在文件的要报出来，别静默 */
  const linkRe = /\]\(([^)\s]+?\.md)(?:#[^)]*)?\)/g;
  let catalogLinks = 0;
  const catalogMissing = [];
  for (let m = linkRe.exec(body); m; m = linkRe.exec(body)) {
    catalogLinks += 1;
    const rel = m[1].trim();
    if (!fs.existsSync(path.resolve(ROOT, rel))) catalogMissing.push(rel);
  }

  return {
    slug: CATALOG_SLUG,
    source: CATALOG_FILE,
    title: meta.title || rendered.title || "总目录",
    area: "总目录",
    category: "总目录",
    categoryLabel: "总目录",
    short: "总目录",
    summary: meta.summary || summarize(body),
    tags: ["总目录"],
    manualOrder: -1,
    docDate: meta.date || "",
    html: rebaseHtml(highlightCodeComments(rendered.html), ROOT, CATALOG_SLUG),
    toc: rendered.toc,
    chars: body.replace(/\\s/g, "").length,
    updated: stat.mtime.toISOString().slice(0, 10),
    mtime: stat.mtime.toISOString(),
    birthtime: stat.birthtime ? stat.birthtime.toISOString() : "",
    hash: crypto.createHash("sha256").update(rawText, "utf8").digest("hex"),
    catalogLinks,
    catalogMissing,
    kind: "笔记",
    order: 0,
  };
};
const catalogDoc = collectCatalog();
const CATALOG_ACTIVE = catalogDoc ? CATALOG_SLUG : "";
if (catalogDoc) {
  console.log(`  总目录 ${catalogDoc.catalogLinks} 条链接` + (catalogDoc.catalogMissing.length ? `，未解析：${catalogDoc.catalogMissing.join(", ")}` : "，全部有效"));
}
if (catalogDoc) {
  docs.unshift(catalogDoc);
  docs.forEach((doc, index) => { doc.order = index; });
}

/* 双时间：createdAt 第一次创建，updatedAt 最后一次内容变化。
   清单持久化，构建本身不刷新创建时间。 */
const timesPath = path.join(OUTPUT_DIR, "_meta", "file-times.json");
let times = {};
try { times = JSON.parse(fs.readFileSync(timesPath, "utf8")); } catch { times = {}; }
for (const doc of docs) {
  const old = times[doc.source] || {};
  const birth = doc.birthtime && !doc.birthtime.startsWith("1970") ? doc.birthtime : doc.mtime;
  doc.createdAt = old.createdAt || birth;
  doc.updatedAt = old.hash && old.hash === doc.hash ? (old.updatedAt || doc.mtime) : doc.mtime;
  if (doc.updatedAt < doc.createdAt) doc.updatedAt = doc.createdAt;
  doc.created = doc.createdAt.slice(0, 10);
  doc.updated = doc.updatedAt.slice(0, 10);
  doc.updatedFull = doc.updatedAt.slice(0, 16).replace("T", " ");
  times[doc.source] = { createdAt: doc.createdAt, updatedAt: doc.updatedAt, hash: doc.hash };
}
writeIfChanged(timesPath, JSON.stringify(times, null, 2) + "\n");

/* 版本号取内容指纹，不用时间戳：内容没变，生成物就完全一致 */
BUILD_ID = crypto.createHash("sha1").update(docs.map((doc) => doc.hash).join("|")).digest("hex").slice(0, 10);

/* 每篇正文单独成文件，文件名用 slug 的短哈希，新增/改名不互相覆盖 */
const docId = (slug) => crypto.createHash("sha1").update(slug, "utf8").digest("hex").slice(0, 10);
const withSource = (html, source) => `<!-- source: ${source} -->\n<!-- source-root: 专升本备考/DSH-woker -->\n${html}`;
const sourceComment = (source) => `<!-- source: ${source} -->\n<!-- source-root: 专升本备考/DSH-woker -->\n`;

const indexDocs = docs.map((doc) => {
  /* md 互链里的 v= 用内容指纹（构建号），不是启动时间戳 */
  doc.html = String(doc.html).split("view.html?v=" + INITIAL_BUILD_ID).join("view.html?v=" + BUILD_ID);
  const id = docId(doc.slug);
  const [cy, cm, cd] = doc.created.split("-");
  const dateDir = `${cy}/${cm}/${cd}`;
  const htmlFile = `${dateDir}/doc-${id}.html`;
  const contentFile = `content/${dateDir}/${id}.js`;
  const payload = {
    slug: doc.slug,
    source: doc.source,
    title: doc.title,
    area: doc.area,
    category: doc.category,
    categoryLabel: doc.categoryLabel,
    tags: doc.tags,
    short: doc.short,
    html: doc.html,
    toc: doc.toc,
    chars: doc.chars,
    created: doc.created,
    updated: doc.updated,
    updatedFull: doc.updatedFull,
  };
  writeIfChanged(
    path.join(OUTPUT_DIR, contentFile),
    `// source: ${doc.source}\n// source-root: 专升本备考/DSH-woker\nwindow.__DSH_DOC = ${JSON.stringify(payload)};\n`
  );

  const page = `${sourceComment(doc.source)}${head(`${doc.title} · 专升本 笔记`)}
<body class="reader-page">
<header class="topbar">
  <a class="topbar-back" href="index.html?v=${BUILD_ID}#all">← 目录</a>
  ${CATALOG_ACTIVE && doc.slug !== CATALOG_ACTIVE ? `<a class="topbar-back" href="../../../view.html?v=${BUILD_ID}#doc=${encodeURIComponent(CATALOG_ACTIVE)}">▤ 总目录</a>` : ""}
  <span class="topbar-title">专升本 笔记</span>
  <div class="topbar-actions">
    <a class="icon-btn" href="../../../${areaHome(doc.area)}" title="返回${doc.area}主页">← ${doc.area}主页</a>
    <a class="icon-btn" href="../../../${subject.siteHome}" title="返回网站主页">⌂ 主页</a>
  </div>
</header>
<main class="reader-shell reader-single">
  <div class="doc-wrap">
    <header class="doc-head">
      <span class="card-tag">${escapeHtml(doc.category)}</span>
      <h1>${escapeHtml(doc.title)}</h1>
      <div class="doc-meta">数据来源：${escapeHtml(doc.source)} · 创建 ${doc.created} · 更新于 ${doc.updatedFull}${doc.created !== doc.updated ? " · 已更新" : ""}</div>
    </header>
    <article class="doc">${doc.html}</article>
  </div>
</main>
<footer class="page-footer"><span>专升本 · 笔记归档</span><span>数据来源：${escapeHtml(doc.source)}</span></footer>
<script>window.MathJax = { tex: { inlineMath: [['\\\\(', '\\\\)']], displayMath: [['\\\\[', '\\\\]']], processEscapes: true }, options: { skipHtmlTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'option', 'math', 'annotation', 'annotation-xml', 'mjx-container'] }, chtml: { scale: 1.0 } };</script>
<script src="../共享配置/vendor/mathjax/es5/tex-chtml-full.js?v=${ASSET_VERSION}"></script>
<script src="../共享配置/vendor/katex/katex.min.js?v=${ASSET_VERSION}"></script>
<script src="../共享配置/vendor/katex/auto-render.min.js?v=${ASSET_VERSION}"></script>
<script>
try { renderMathInElement(document.body, { delimiters: [{left:"$$",right:"$$",display:true},{left:"$",right:"$",display:false}], throwOnError:false }); } catch (e) {}
</script>
</body>
</html>
`.replace(/href="\.\.\/共享配置\//g, 'href="../../../../共享配置/')
  .replace(/src="\.\.\/共享配置\//g, 'src="../../../../共享配置/')
  .replace(/href="index\.html\?v=/g, 'href="../../../index.html?v=');
  writeIfChanged(path.join(OUTPUT_DIR, htmlFile), page);

  return {
    slug: doc.slug,
    source: doc.source,
    title: doc.title,
    area: doc.area,
    category: doc.category,
    categoryLabel: doc.categoryLabel,
    tags: doc.tags,
    short: doc.short,
    summary: doc.summary,
    headings: doc.toc.map((item) => item.text).join(" "),
    chars: doc.chars,
    created: doc.created,
    updated: doc.updated,
    updatedFull: doc.updatedFull,
    kind: doc.kind,
    file: contentFile,
    htmlFile,
  };
});

/* 清理上一轮留下、这次已不存在的正文页与正文数据（测试/改名/删除都会留下孤儿） */
const pruneStaleDocPages = (indexDocs) => {
  const keepPages = new Set(indexDocs.map((doc) => doc.htmlFile));
  const keepData = new Set(indexDocs.map((doc) => doc.file));
  let removed = 0;
  const walkDir = (dir, rel = "") => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const relPath = rel ? rel + "/" + entry.name : entry.name;
      if (entry.isDirectory()) { walkDir(path.join(dir, entry.name), relPath); continue; }
      const isDocPage = /^doc-[a-f0-9]+\.html$/i.test(entry.name);
      const isDocData = /\.js$/i.test(entry.name) && rel.startsWith("content/");
      if (!isDocPage && !isDocData) continue;
      const list = isDocPage ? keepPages : keepData;
      if (list.has(relPath)) continue;
      fs.unlinkSync(path.join(dir, entry.name));
      removed += 1;
    }
  };
  walkDir(OUTPUT_DIR);
  return removed;
};
const prunedDocs = pruneStaleDocPages(indexDocs);
if (prunedDocs) console.log(`  - 清理过期正文 ${prunedDocs} 个`);

const data = {
  sourceRoot: CFG.sourceRoot || ".",
  generatedFrom: "共享配置/配置.json",
  subject: "zhuanshengben",
  subjectName: CFG.name || "专升本",
  description: CFG.description,
  /* 顶层分类 → 科目主页；阅读页用它决定「← 科目主页」指哪 */
  areaPages: Object.fromEntries(
    AREAS.map((area) => [area.name, { label: area.label, home: area.home }])
  ),
  areas: AREAS.map((area) => area.name),
  catalog: CATALOG_ACTIVE,
  buildId: BUILD_ID,
  docs: indexDocs,
  tree: buildFolderTree(indexDocs),
};
writeIfChanged(path.join(OUTPUT_DIR, "data.json"), JSON.stringify(data, null, 2));
writeIfChanged(path.join(OUTPUT_DIR, "data.js"), "// source: 共享配置/配置.json\n// source-root: 专升本备考/DSH-woker\nwindow.DSH_INDEX = " + JSON.stringify(data) + ";\n");
writeIfChanged(path.join(OUTPUT_DIR, "index.html"), withSource(buildIndex(subject, docs, BUILD_ID), "共享配置/配置.json"));
const viewHtml = buildView(subject).replace("</head>", `<script>if (!location.hash.startsWith("#doc=")) location.replace("index.html?v=${BUILD_ID}#all");</script></head>`);
writeIfChanged(path.join(OUTPUT_DIR, "view.html"), withSource(viewHtml, "共享配置/配置.json"));

if (copiedAssets.length) console.log(`  + 复制资源 ${copiedAssets.length} 个 → html/assets/`);
console.log(`✓ 专升本：${docs.length} 篇，输出 ${path.relative(ROOT, OUTPUT_DIR)}/，索引 ${(fs.statSync(path.join(OUTPUT_DIR, "data.js")).size / 1024).toFixed(1)} KB`);
