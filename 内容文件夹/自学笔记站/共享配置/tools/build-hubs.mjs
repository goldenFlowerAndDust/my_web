/* 2026-12-24 · 统一四科“学习主页”生成器（HTML/CSS/JavaScript/Python）
   沿用已获认可的 MySQL / Node.js 学习主页：同一套 博客主页样式表.css、同一条 topnav（六科+网站主页+问AI）、
   同款 hero / stats / 学习路线 / 归档入口 / 学习建议。旧四科博客原页先备份在计划基线。
   只读 data.json 拿真实统计；只写四个博客 HTML。不改源笔记。 */
import fs from "node:fs";
import path from "node:path";

const HERE = import.meta.dirname;
const SHARED = path.resolve(HERE, "..");
const SITE = path.resolve(SHARED, "..");
const CONTENT = path.resolve(SITE, "..");
const BLOG = path.join(CONTENT, "自建本地网站", "导航栏内容", "博客");
const data = JSON.parse(fs.readFileSync(path.join(SITE, "html", "data.json"), "utf8"));
const count = (subject, kind) => data.docs.filter((d) => (!subject || d.subject === subject) && (!kind || d.kind === kind)).length;
const H = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
const dirHref = (subject) => "../../../自学笔记站/html/index.html#dir=" + encodeURIComponent(subject);
const allHref = "../../../自学笔记站/html/index.html#all";

const siblings = [
  ["python博客.html", "Python"], ["JavaScript博客.html", "JavaScript"], ["HTML博客.html", "HTML"],
  ["CSS博客.html", "CSS"], ["MySQL博客.html", "MySQL"], ["Node.js博客.html", "Node.js"],
];

const hubs = [
  {
    file: "HTML博客.html", subject: "HTML·CSS", short: "HTML", navFile: "HTML博客.html", lang: "web",
    eyebrow: "HTML · STUDY HUB", title: "HTML 学习主页",
    desc: "从 HTML5 骨架、文本、列表、图片与路径，到链接、表格、表单和语义化标签。把全量 HTML 页面按真实目录归档，原文可搜索、可复制，也能直接打开看到效果。",
    action: "进入 HTML·CSS 笔记目录 →",
    stats: [[count("HTML·CSS"), "篇 HTML·CSS 文档"], [count("HTML·CSS", "html"), "篇 HTML"], [count("HTML·CSS", "css"), "篇 CSS"]],
    intro: "先认识骨架与常用标签，再练图片路径、链接、表格和表单；每读完一节都回到归档里找一个能打开看效果的例子。",
    topics: [
      ["01 · SKELETON", "基础骨架", "VSCode 快捷键、HTML5 声明、head / meta / title、标题、段落、换行与水平线。", "问骨架怎么写 →"],
      ["02 · TEXT", "文本与列表", "常用文本标签、有序列表、无序列表及嵌套，以及块级和行内元素。", "问文本和列表 →"],
      ["03 · IMAGE", "图片与路径", "img 的 width / height / alt，同级、父级、子级路径和常见错路径。", "问图片路径 →"],
      ["04 · LINK", "超链接", "a 标签、外部链接、锚点与相对路径，知道一次点击该去哪。", "问超链接 →"],
      ["05 · TABLE", "表格与合并", "table / tr / td、跨行跨列、单元格合并和基础样式。", "问表格属性 →"],
      ["06 · FORM", "表单与语义化", "form 和表单控件、HTML5 新标签、语义化布局与可访问性基础。", "问表单与语义化 →"],
    ],
    note: "学习建议：写完一个标签就跑一次浏览器，对照归档里的成品页面看效果；遇到跑不出效果，先检查标签有没有闭合、路径有没有写对，再点问 AI。",
  },
  {
    file: "CSS博客.html", subject: "HTML·CSS", short: "CSS", navFile: "CSS博客.html", lang: "web",
    eyebrow: "CSS · STUDY HUB", title: "CSS 学习主页",
    desc: "从选择器、引入方式、字体/背景/文本/表格属性，到盒模型、浮动、定位、Flex、Grid 与动画。所有 CSS 文件与 HTML/CSS 笔记都按目录归档，原文不变。",
    action: "进入 HTML·CSS 笔记目录 →",
    stats: [[count("HTML·CSS", "css"), "篇 CSS"], [count("HTML·CSS"), "篇 HTML·CSS 文档"], [count("HTML·CSS", "html"), "篇 HTML 示例"]],
    intro: "先练选择器和基础声明，再做盒模型与布局；多打开原 HTML 看样式效果，样式文件本身就是可高亮阅读的代码。",
    topics: [
      ["01 · BASICS", "CSS 简介与引入", "CSS 的作用、三种引入方式、注释、基础语法与调试习惯。", "问 CSS 引入 →"],
      ["02 · SELECTORS", "选择器", "基础、组合、属性、结构伪类与用户行为伪类选择器。", "问选择器 →"],
      ["03 · TEXT", "字体、文本与背景", "字体、背景、文本、表格属性和常用取值。", "问文字样式 →"],
      ["04 · LAYOUT", "布局基础", "盒模型、块级/行内元素、display、浮动、定位、Flex 与 Grid。", "问页面布局 →"],
      ["05 · EFFECT", "动画与特效", "transition、animation、轮播图、雪碧图和字体图标。", "问动画与特效 →"],
      ["06 · REVIEW", "综合与复习", "课堂练习、作业页面、专题复习与知识漏洞查补。", "问复习重点 →"],
    ],
    note: "学习建议：每学完一个属性，先在原 HTML 里改一行看效果；再去全量目录里搜同类页面，比较不同写法。原 HTML 的图片、视频与样式都原样保留，新站不会覆盖它们。",
  },
  {
    file: "JavaScript博客.html", subject: "JavaScript", short: "JavaScript", navFile: "JavaScript博客.html", lang: "javascript",
    eyebrow: "JAVASCRIPT · STUDY HUB", title: "JavaScript 学习主页",
    desc: "从 JS 历史、变量、数据类型、运算符、条件和循环，到函数、对象、数组、字符串、BOM、DOM 与自学项目。课程 HTML 与对应的 JS 源码都在同一个全量目录里。",
    action: "进入 JavaScript 笔记目录 →",
    stats: [[count("JavaScript"), "篇 JavaScript 文档"], [count("JavaScript", "html"), "篇 HTML 笔记"], [count("JavaScript", "js"), "个 JS 源码"]],
    intro: "先学基础和函数，再进浏览器交互阶段；每读完一节能顺着同一目录打开 HTML 和 JS 源码，源码用带语法高亮的阅读页查看。",
    topics: [
      ["01 · BASICS", "基础语法", "JS 课程介绍、JS 简史、书写位置、变量命名、数据类型、运算符、条件与循环。", "问基础语法 →"],
      ["02 · FUNCTIONS", "函数与对象", "函数参数与返回值、作用域、预解析、对象、数组、字符串、数字、Date 与 JSON。", "问函数与对象 →"],
      ["03 · BOM", "BOM 与浏览器", "弹层、地址栏、窗口尺寸、滚动距离、历史记录、定时器和浏览器本地存储。", "问 BOM →"],
      ["04 · DOM", "DOM", "初始 DOM、获取元素、操作元素属性，以及课堂 DOM 练习。", "问 DOM →"],
      ["05 · PROJECTS", "自学项目", "全选/反选、复选框、年份月份、数组排序、成绩查询、简易计算器和待办清单。", "问项目思路 →"],
      ["06 · PRACTICE", "课堂作业", "课后作业、阶段练习与错题补漏；HTML 展示页和 JS 源码可分别成卡阅读。", "问作业思路 →"],
    ],
    note: "学习建议：原 HTML 页面点开就能运行；对应 .js 源码现在会进入带语法高亮的渲染页，不再只是纯文本。每学一个知识点，回去对照源码和页面效果。",
  },
  {
    file: "python博客.html", subject: "Python", short: "Python", navFile: "python博客.html", lang: "python",
    eyebrow: "PYTHON · STUDY HUB", title: "Python 学习主页",
    desc: "从环境搭建、字面量、流程控制、数据容器、函数、模块，到面向对象、异常处理、文件读写和二级 Python 备考。HTML 笔记、Python 源码和文字文本都在同一目录。",
    action: "进入 Python 笔记目录 →",
    stats: [[count("Python"), "篇 Python 文档"], [count("Python", "py"), "个 .py 源码"], [count("Python", "html"), "篇 HTML 笔记"]],
    intro: "先从启航和核心语法顺序读，再练函数、数据容器与面向对象；遇到交互笔记点击链接时，会在正文里加载对应知识点。",
    topics: [
      ["01 · START", "Python 启航", "解释器安装、VSCode / PyCharm 环境、入门程序剖析与基本输入输出。", "问入门环境 →"],
      ["02 · CORE", "数据与流程控制", "字面量、变量、数据类型、运算符、字符串、if / match、for / while 循环。", "问核心语法 →"],
      ["03 · CONTAINERS", "数据容器", "list、tuple、dict、str、set，切片、常用方法与推导式。", "问数据容器 →"],
      ["04 · FUNCTIONS", "函数、模块与异常", "函数参数、返回值、作用域、递归、匿名函数、类型注解、模块与包、异常处理。", "问函数与模块 →"],
      ["05 · OOP & FILES", "面向对象与文件", "类、实例、属性、方法、继承多态、文件读写、with 语句与 JSON。", "问面向对象 →"],
      ["06 · EXAM", "二级 Python 与备考", "计算机二级 Python 选择题、代码实操、错题总结与考前复习。", "问二级 Python →"],
    ],
    note: "学习建议：Python 的交互笔记（页面里的 loadContent 链接）请用本地 HTTP 打开；file:// 双击会被浏览器阻止 fetch。正文里的链接会按原来的相对路径展开，不改写原页。",
  },
];

const pageOf = (h) => {
  const nav = siblings.map(([file, label]) => `<a href="${file}"${file === h.navFile ? ' aria-current="page"' : ""}>${label}</a>`).join("\n    ");
  const topics = h.topics.map(([kicker, title, desc, ai]) => `    <li>
      <span class="blog-card-kicker">${H(kicker)}</span>
      <h2>${H(title)}</h2>
      <p>${H(desc)}</p>
      <a href="../../../AI答疑/编程语言AI/index.html?lang=${h.lang}">${H(ai)}</a>
    </li>`).join("\n");
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <script>try{document.documentElement.dataset.theme=localStorage.getItem("programmingTutor.theme")||"dark"}catch(e){document.documentElement.dataset.theme="dark"}</script>
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${H(h.title)}</title>
    <meta name="description" content="${H(h.title)}：全量统一的自学笔记目录、学习路线与 AI 答疑入口。">
    <link rel="stylesheet" href="../../../自建网站中用到的外部引用/自建网站用的样式表/博客主页样式表.css">
    <script src="博客主题.js" defer></script>
    <link rel="stylesheet" href="../../../AI答疑/共享工具/工具函数/月份历史.css?v=20261105-3">
</head>
<body class="blog-page">
<nav class="blog-topnav">
  <a class="blog-brand" href="../../../AI答疑/编程语言AI/index.html?lang=${h.lang}">${H(h.short)} · 学习主页</a>
  <div class="blog-nav-links">
    ${nav}
    <a class="blog-ai" href="../../../../index.html">⌂ 网站主页</a>
    <a class="blog-ai" href="../../../AI答疑/编程语言AI/index.html?lang=${h.lang}">问 AI</a>
    <button type="button" class="blog-theme-toggle" data-theme-toggle>☀️ 亮色</button>
  </div>
</nav>

<main class="blog-home">
  <section class="blog-hero" aria-labelledby="${h.short.toLowerCase()}-title">
    <span class="blog-eyebrow">${H(h.eyebrow)}</span>
    <h1 id="${h.short.toLowerCase()}-title">${H(h.title)}</h1>
    <p>${H(h.desc)}</p>
    <div class="blog-hero-actions">
      <a class="blog-action primary" href="${dirHref(h.subject)}">${H(h.action)}</a>
      <a class="blog-action" href="${allHref}">全部文档 · 四科 399 篇</a>
      <a class="blog-action" href="../../../AI答疑/编程语言AI/index.html?lang=${h.lang}">问 ${H(h.short)} AI</a>
    </div>
    <div class="blog-hero-stats" aria-label="学习内容统计">
${h.stats.map(([n, label]) => `      <div class="blog-hero-stat"><strong>${n}</strong><span>${H(label)}</span></div>`).join("\n")}
    </div>
  </section>

  <div class="blog-section-head">
    <div>
      <h2>学习路线</h2>
      <p>${H(h.intro)}</p>
    </div>
    <span class="blog-section-mark">ROADMAP · 01—06</span>
  </div>

  <ul class="blog-topic-grid">
${topics}
    <li class="is-featured">
      <div class="blog-featured-copy">
        <span class="blog-card-kicker">ARCHIVE · ALL ${H(h.short.toUpperCase())}</span>
        <h2>${H(h.short)} 笔记归档</h2>
        <p>与 HTML、CSS、JavaScript、Python 四科共用「自学笔记」全量目录；路径、源码与原文都保留，支持文件夹、全部文档与搜索。文件卡直接打开原页面，代码文件进入带语法高亮的阅读页。</p>
      </div>
      <a href="${dirHref(h.subject)}">${H(h.action)}</a>
    </li>
  </ul>

  <div class="blog-note">
    <strong>学习建议：</strong>${H(h.note.replace(/^学习建议：\s*/, ""))}
  </div>
</main>

<script src="../../../AI答疑/共享工具/工具函数/月份历史.js?v=20261105-3" data-subject="code" data-language="${h.lang}"></script>
</body>
</html>
`;
};

for (const h of hubs) {
  const target = path.join(BLOG, h.file);
  const page = pageOf(h);
  fs.writeFileSync(target, page, "utf8");
  console.log(h.file, Buffer.byteLength(page), "bytes", h.stats.map((x) => x.join(" ")).join(" / "));
}
