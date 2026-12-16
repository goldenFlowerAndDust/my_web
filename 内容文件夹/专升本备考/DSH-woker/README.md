# DSH 笔记站 · 交接说明

> **30 秒速览**：把 `.md` 放进 `DSH-woker/<科目>/<分类>/`，双击 `共享配置/构建笔记.bat`，脚本把它编译成网页，出现在 `DSH-woker/html/index.html` 的目录页里。没有数据库、没有服务器、没有框架，纯静态，双击就能看。

- 源码根：`D:\GitHub\my_web\内容文件夹\专升本备考\DSH-woker\`
- 生成物：`DSH-woker\html\`（**全部自动生成，不要手改**）
- 构建：`node 共享配置\tools\build.mjs` 或双击 `共享配置\构建笔记.bat`
- 详细使用说明：[共享配置/说明.md](共享配置/说明.md)
- 本次改造记录（四份指南）：[共享配置/文档/2026-11-29-四指南实施记录.md](共享配置/文档/2026-11-29-四指南实施记录.md)

---

## 0. 公式渲染（每次写 md 先看这一条）

- **写 md 一律 KaTeX**：行内 `$...$`、块级 `$$...$$`；
- **不要写 `\(...\)` / `\[...\]`**（Typora 预览看不到这种写法；MathJax 只留在网页层备用，不进入 md 写作）；
- 公式里不写裸 `<`/`>`，用 `\lt`/`\gt`；金额同段不写两个裸 `$`（`\$5`、`¥5`、`5 元`）；表格公式含 `|` 直接写；块级 `$$` 单独成行；
- 独立包 `公式渲染独立包` 只当**出图工具**用（`node tools\md2png.mjs <md> <png>`，已实测可出图）；不改变 md 写法；
- 依据与细节：[共享配置/文档/2026-12-15-公式渲染独立包接入记录.md](共享配置/文档/2026-12-15-公式渲染独立包接入记录.md)

---

## 1. 这是什么

一套「Markdown 笔记 → 静态网页」的最小系统，服务于专升本备考资料。核心思路：**内容只有一个数据源（md），页面全部由脚本生成**。

- 加一篇笔记不用改任何 HTML；
- 目录页只加载「索引」（元数据），点开某篇才加载「正文」，笔记再多也不拖慢首屏；
- 公式用本地 KaTeX 渲染，离线可用（网页层另有本地 MathJax 备用，内容侧不写 MathJax 定界符）；写法见第 0 节；
- 顶层分类 = 科目文件夹，内层分组 = 分类文件夹，卡片标签显示科目。

同款实现（参考基线）：`D:\GitHub\my_web\内容文件夹\node.js\共享配置\`。

---

## 2. 目录结构

```text
DSH-woker/
├─ README.md                        ← 本文件
├─ 共享配置/                        ← 构建器与共用资源，不放笔记
│  ├─ 配置.json                     ← 标题、输出目录、科目顺序、分组顺序、排除项
│  ├─ 构建笔记.bat                  ← 双击构建
│  ├─ tools/build.mjs               ← 构建脚本（Node ESM，无第三方依赖）
│  ├─ js/index.js                   ← 目录页脚本
│  ├─ js/reader.js                  ← 阅读页脚本
│  ├─ css/notes.css                 ← 目录页 + 阅读页样式
│  ├─ vendor/katex/                 ← 本地 KaTeX（含字体）
│  ├─ 说明.md                       ← 使用说明
│  ├─ 文档/                         ← 实施记录
│  └─ _legacy/20261129-旧版共享配置/ ← 改前备份，可删
├─ html/                            ← 自动生成（不要手改）
│  ├─ index.html                    ← 目录页
│  ├─ view.html                     ← 阅读页（按需加载正文）
│  ├─ data.js / data.json           ← 索引（元数据 + buildId + 科目主页映射 + catalog）
│  ├─ YYYY/MM/DD/doc-<hash>.html    ← 每篇笔记的独立页面（按创建日期分目录）
│  ├─ content/YYYY/MM/DD/<hash>.js  ← 正文，每篇一个
│  ├─ assets/<slug>/                ← 笔记图片资源（构建自动复制，源删了自动清）
│  └─ _meta/file-times.json         ← 双时间清单（创建/更新，构建不刷新创建时间）
├─ 英语/  语法/ 后缀/ 词根/ 构词/      ← 源笔记
├─ 数学/  公式速查/ 不定积分/
├─ 信息技术/                        ← 暂无笔记（含跳转页 index.html）
├─ 政治/                            ← 暂无笔记（含跳转页 index.html）
└─ _legacy/                         ← 旧版科目页面备份，可删
```

`英语/index.html` 等科目目录下的 `index.html` 是**迁移跳转页**，会转到 `html/index.html?area=<科目>`；不是构建产物，也不要改。

---

## 3. 配置（`共享配置/配置.json`）

```json
{
  "name": "专升本",
  "kicker": "ZHUANSHENGBEN · NOTES",
  "description": "……",
  "output": "html",
  "groupOrder": ["语法", "后缀", "词根", "构词", "公式速查", "不定积分"],
  "exclude": ["html", "共享配置", "_legacy", "_preview", "node_modules", ".git"],
  "areas": [
    { "name": "英语", "label": "英语", "home": "../../自建本地网站/导航栏内容/专升本/英语/专升本英语.html" },
    { "name": "数学", "label": "数学", "home": "../../自建本地网站/导航栏内容/专升本/数学/专升本数学.html" },
    { "name": "信息技术", "label": "信息技术", "home": "../../自建本地网站/导航栏内容/专升本/信息技术/专升本信息技术.html" },
    { "name": "政治", "label": "政治", "home": "../../自建本地网站/导航栏内容/专升本/政治/专升本政治.html" }
  ]
}
```

- `areas[].home` 相对 **DSH-woker 根**；构建时换算成从 `html/` 出发的相对路径；
- `areas` 的顺序就是目录页顺序；新增科目 = 加一条 `areas` + 建同名一级文件夹；
- 网站主页固定算作 `DSH-woker/../../../index.html`（`build.mjs` 的 `SITE_HOME`），换层级要改这里。

---

## 4. 数据格式

### 4.1 索引 `html/data.js`

```js
window.DSH_INDEX = {
  subject: "zhuanshengben",
  subjectName: "专升本",
  description: "……",
  buildId: "1795941872387",          // 每次构建变化，用于破缓存
  generatedAt: "2026-11-29 16:47",
  areaPages: { "英语": { "label": "英语", "home": "../../../…专升本英语.html" } },
  areas: ["英语", "数学", "信息技术", "政治"],
  docs: [{
    slug: "英语/语法/v+ing知识点总结",   // 相对路径去掉 .md
    source: "英语/语法/v+ing知识点总结.md",
    title: "v+ing 形式知识点总结（附词性标注）",
    area: "英语", category: "语法", short: "语法",
    summary: "……", headings: "词性标注说明 一、一个形式……",
    chars: 11017, updated: "2026-11-16", kind: "笔记",
    file: "content/2026/11/16/xxxx.js",   // 正文
    htmlFile: "2026/11/16/doc-xxxx.html"  // 单篇页
  }]
};
```

### 4.2 正文 `html/content/YYYY/MM/DD/<hash>.js`

```js
window.__DSH_DOC = { slug, source, title, area, category, categoryLabel, tags, short, html, toc, chars, created, updated, updatedFull };
```

`categoryLabel` 是分类显示别名（配置 `categoryAliases`），`tags` 来自 frontmatter，缺省为空。

正文是**预渲染好的 HTML**，阅读页不再解析 Markdown，直接把 `html` 注入。

---

## 5. 构建做了什么

1. 扫盘：递归找 `DSH-woker` 下所有 `.md`，跳过 `exclude` 里的目录；根目录 `.md` 默认不收（`总目录.md` 例外，见下）；
2. 分类：一级文件夹 = `area`，第一层子文件夹 = `category`；文件直接放在一级文件夹里时 `category = area`；未配置的新分类自动排在后面；
3. 读 frontmatter（可选）：`title / summary / date / tags / order`，剥掉后不参与正文与字数统计；
4. 转 HTML：自写转换器（标题/列表/引用/代码/表格/公式/任务框），收集 h2/h3 生成 `toc`，第一个 `# 标题`（或 frontmatter `title`）作为标题；
5. 资源：把各细分类 `assets/` 复制到 `html/assets/<slug>/`，正文里的 `assets/...` 改写成阅读页可达路径；
6. 排序：同分类内 `order` 小的在前，没写的排后面；分类之间按 `groupOrder`；
7. 总目录（可选）：根目录 `总目录.md` 收录为特殊笔记（slug=`总目录`，排第一），并在目录页/正文页顶部加入口；顺带检查里面的 md 链接，指向不存在的文件会在构建日志里报出来；
8. 写正文：`content/YYYY/MM/DD/<sha1(slug) 前10位>.js`；写单篇页 `YYYY/MM/DD/doc-<hash>.html`（目录按**创建日期**）；
9. 写索引：`data.js`（含 buildId、areaPages、catalog）+ `data.json`；md 互链里的 `?v=` 用内容指纹 buildId；
10. 写页面：`index.html`、`view.html`；
11. 清理：上一轮生成物里这次不存在的正文页/正文数据/资源目录会删掉（日志会打印清理数量）。

---

## 6. 新增一篇笔记

```text
1. 把 xxx.md 放进  DSH-woker/<科目>/<分类>/
2. 双击  DSH-woker/共享配置/构建笔记.bat
3. 打开  DSH-woker/html/index.html
```

```text
✓ 专升本：11 篇，输出 html/，索引 15.6 KB
```

md 写作约定：

- 首行 `# 标题` 作为笔记标题，正文里不再重复显示；
- `##`、`###` 自动进左侧目录；写了「## 目录」这一节会在构建时自动跳过；
- 公式：**写 md 一律只用 KaTeX**——行内 `$...$`、独立 `$$...$$`；`\(...\)`/`\[...\]` 只留给网页层 MathJax 备用，md 里不写（Typora 预览看不到），详见第 0 节与 `文档/2026-12-15-公式渲染独立包接入记录.md`；构建器会规范化常见错误写法（假乘方、全角标点等）；公式里用 `\lt`/`\gt`，不要写裸 `<`/`>`；
- 文件名可以中文；`slug` 是相对路径，不同分类下同名文件不冲突。

---

## 7. 页面能力

**目录页 `html/index.html`**

- 顶层科目 chips；卡片按「科目 → 分类」分组；
- 搜索语法：空格 = AND、`"精确短语"`、`date:2026-11-16`、`cat:语法`、`area:英语`、`title:词根`、`-排除`；
- 日期筛选：年（输入 + 候选）、月 1–12、日（只列真实日期，两两成对）；
- 跳到分组、排序、重置筛选、最新归档、今天更新条、深色模式、窄屏单列；
- **重置筛选**：一次点击清空搜索、顶层分类、内层分组、类型、年/月/日，关掉日期弹层，并清掉地址栏里的筛选参数；**不动主题、字号、打印设置和排序**（排序是展示偏好）；
- 网址参数：`?area=数学`、`?q=词根`、`?date=2026-11-16`、`?year=2026&month=11&day=16`、`?group=语法`、`?sort=updated`。

**阅读页 `html/view.html`**

- 路由 `view.html?v=<buildId>#doc=<encodeURIComponent(slug)>`；
- 顶栏：`← 目录` / `← <科目>主页`（按该篇 area 自动填）/ `⌂ 主页` / 页内 / AM / 打印 / ☾；
- 页内目录、滚动高亮、上下篇、← → 翻页、Esc 返回目录、阅读进度、代码块复制、KaTeX；
- 窄屏页内目录是左下角 ☰ 抽屉；右下角只有 ↑ 回到顶部；
- **slug 找不到直接报「找不到这篇笔记」**，不回退到第一篇。

**单篇页 `html/YYYY/MM/DD/doc-*.html`**

- 无脚本可读；顶部 `← 目录` / `← <科目>主页` / `⌂ 主页`。

---

## 8. 入口与返回（改错位置最常见）

| 页面 | 入口写法 |
|---|---|
| 网站主页 `my_web/index.html` | 「专升本准备」里：`内容文件夹/专升本备考/DSH-woker/html/index.html?v=20261129` |
| 专升本英语主页 | hero 快捷链接 + `07 · DSH NOTES` 板块 → `../../../../专升本备考/DSH-woker/html/index.html?area=英语` |
| 专升本数学主页 | `<ol><li>` 第一段「DSH 笔记」→ 同上，`?area=数学` |
| 专升本信息技术 / 政治主页 | `<ol><li>` 里「DSH 笔记」→ 同上，`?area=信息技术` / `?area=政治` |
| 笔记站 → 网站主页 | `../../../../index.html` |
| 笔记站 → 科目主页 | `../../../自建本地网站/导航栏内容/专升本/<科目>/专升本<科目>.html` |

> 数学 / 信息技术 / 政治主页由 `专升本-博客.js` 渲染，首屏的「⌂ 网站主页」是脚本生成的；英语主页是静态 HTML。
> 该脚本原先只读 `<ol>` 的第一个 `<li>`，已改成按顺序合并所有 `<li>`——**在 `<ol>` 里分段写 `<li>` 不会再丢内容**。

---

## 9. 设计约束（踩过的坑）

- **`file://` 不能 fetch**：索引与正文都用 `<script>` 注入；
- **索引只放元数据**：正文按篇独立，索引约 1.4 KB/篇（含章节标题，用于搜索），500 KB 约 350 篇；真超了按 `area` 再拆索引；
- **正文文件名用哈希**：新增笔记不会让旧文件改名，缓存不失效；
- **路由与锚点必须分开**：`#doc=<slug>` 只表示换文章，`#sec-3` 只表示跳节；左侧目录点击用 `scrollIntoView` 不改 hash；
- **`$$` 必须整块处理**：否则会被拆成 `<p>$$</p>`，KaTeX 匹配不到；
- **构建加 `buildId`**：目录、返回、上下篇、正文内 `.md` 链接都带 `?v=`，避免旧缓存；
- **KaTeX 本地化**：`vendor/katex/` 含字体，不依赖 CDN；
- **共享脚本被 AI答疑归档页复用**：`内容文件夹/AI答疑/答疑归档/<科目>/` 的 `index.html` / `view.html` 直接引用本目录的 `js/index.js`、`js/reader.js`、`css/notes.css`。它们的数据没有 `area` 和 `buildId`，靠脚本的兼容分支工作：**没有 area 就按 category 分组、没有日期控件就自动创建、没有「最新归档 / 重置筛选」按钮就自动补**。改这三个文件必须回归那几页；
- **重置筛选不是「恢复默认外观」**：只清筛选（含 URL 参数），主题、字号、打印、排序都保留，否则用户只是清一次筛选却被迫改了阅读习惯。

---

## 10. 验证与排错

```powershell
node --check "D:\GitHub\my_web\内容文件夹\专升本备考\DSH-woker\共享配置\js\reader.js"
node --check "D:\GitHub\my_web\内容文件夹\专升本备考\DSH-woker\共享配置\js\index.js"
node --check "D:\GitHub\my_web\内容文件夹\专升本备考\DSH-woker\共享配置\tools\build.mjs"
node "D:\GitHub\my_web\内容文件夹\专升本备考\DSH-woker\共享配置\tools\build.mjs"
```

无头截图（Chrome）：

```powershell
& "C:\Program Files\Google\Chrome\Application\chrome.exe" `
  --headless=new --disable-gpu --no-sandbox --hide-scrollbars `
  --user-data-dir="$env:TEMP\dsh-shot" --virtual-time-budget=8000 `
  --window-size=1440,1400 --screenshot="D:\…\shot.png" `
  "file:///D:/GitHub/my_web/内容文件夹/专升本备考/DSH-woker/html/index.html"
```

症状对照：

- **目录页空白 / 提示「清单还没生成」** → `html/data.js` 不存在，重新构建；
- **点开一直「正在加载正文」** → 索引与正文不是同一次构建的，重新构建；
- **公式显示成 `$...$`** → `vendor/katex/` 是否齐全；
- **改了样式没生效** → Ctrl+F5；构建会给 css/js 加版本号；
- **提示「找不到这篇笔记」** → 文件改名/移动导致 slug 变了，从目录重新点；
- **GitHub Pages 上看不到变化** → 本地改完要 `git add / commit / push`。

---

## 11. 不要做的事

- 不要手改 `html/` 里的任何文件（包括 `doc-*.html`、`content/*.js`）；
- 不要在 `共享配置/` 里放笔记；
- 不要删 `html/content/` 里的文件，要删就删源 `.md` 再构建；
- 不要把 KaTeX 换成 CDN；
- 不要删掉共享脚本里的「无 area / 无日期控件」兼容分支（AI答疑归档页依赖它）；
- 不要忘了四个科目主页里改为 `html/index.html?area=...` 之后，同时保留网站主页入口。

---

## 12. 当前内容清单（截至 2026-11-29）

- **英语 9 篇**
  - 语法：`v+ing 形式知识点总结`、`-ly 结尾词族知识点总结`
  - 后缀：`-less 后缀详解`、`-ful 后缀详解`
  - 词根：`quire 单词详解`、`tank 词根辨析`、`port 词根详解`
  - 构词：`re+n 前缀构词法`、`grand 详解`
- **数学 2 篇**
  - 公式速查：`高数常用公式速查`
  - 不定积分：`不定积分第二类换元法`
- **信息技术 / 政治**：暂无，把 `.md` 放进去再构建即可出现。

`_legacy/`、`_preview/`、`共享配置/AI-screenshot/` 都是备份/验证用的，可随时删除，不影响功能。

---

## 13. 给接手者的最短路径

1. 读第 2、3、6 节：知道结构、配置、怎么加笔记；
2. 读第 4、5 节：知道数据形态与构建流程；
3. 改内容 → 只加 `.md`；改样式 → 只动 `共享配置/css/notes.css`；
4. 改目录页行为 → `共享配置/js/index.js`；改阅读页 → `共享配置/js/reader.js`；
5. 改分类/排序/输出目录 → `共享配置/配置.json`；改模板/路径 → `共享配置/tools/build.mjs`，改完必须重新构建；
6. 动共享脚本前，先看第 9 节最后一条（AI答疑归档页复用）。
