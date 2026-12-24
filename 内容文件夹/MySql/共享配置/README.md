# MySQL 笔记归档

只读 `MySql` 下的 `.sql` 原文，生成可直接阅读的 HTML；不修改 SQL，也不把知识做成图片。

## 构建

```powershell
cd /d "D:\GitHub\my_web\内容文件夹\MySql"
node "共享配置\tools\build.mjs"
```

或双击：

```text
共享配置\构建MySQL笔记.bat
```

## 文档

MySQL 相关文档统一放在 `node.js\共享配置\文档`：

- [重置筛选：实现记录](../../node.js/共享配置/文档/2026-11-29-MySQL-重置筛选.md)
- [重置筛选：复刻指南](../../node.js/共享配置/文档/2026-11-29-MySQL-重置筛选-复刻指南.md)

## 输出

```text
MySql/html/
├─ index.html       目录页
├─ view.html        统一阅读界面
├─ data.json        索引
├─ data.js
└─ doc-*.html       每篇 SQL 的独立 HTML
```

## 分类

**顶层分类 = `MySql` 下的一级文件夹**，内层分类 = 该文件夹下的第一层子文件夹：

```text
笔记
├─ 学习笔记存放地
├─ 回顾数据库
└─ dudainfo

查询
└─ 查询（SQL 直接放在 查询/ 下）
```

- 顶层顺序由 `配置.json` 的 `areaOrder` 控制；
- 内层顺序由 `categoryOrder` 控制；
- 同一内层里按 `noteOrder` 再按标题排序；
- SQL 直接放在顶层文件夹里时，`category` 等于 `area`，不再多套一层。

## 数据来源

所有相对路径以 `MySql` 为根目录。

每篇 HTML 顶层：

```html
<!-- source: 笔记/学习笔记存放地/多表查询.sql -->
<!-- source-root: MySql -->
```

`data.json` 每篇有：

```json
{
  "source": "笔记/学习笔记存放地/多表查询.sql",
  "area": "笔记",
  "category": "学习笔记存放地",
  "updated": "2026-09-03",
  "slug": "笔记/学习笔记存放地/多表查询"
}
```

`updated` 取源文件修改日期，日期筛选用 `YYYY-MM-DD`。

## 日期筛选

- 年：可输入，也可从实际存在的年份候选里选；- 月：1–12；
- 日：只列当前年/月实际有 SQL 的日期，两两成对，不出现奇偶错位；
- 清空年/月/日恢复全部；
- 「重置筛选」清空搜索、顶层分类和日期；
- 顶部「最新归档」打开更新日期最新的一篇；
- 支持深链：`?year=2026&month=11&day=17`、`?date=2026-11-17`、`?date=today`、`?area=查询`。

## 链接

- 目录页：`⌂ 网站主页` + `← MySQL 博客`
- 阅读页/单篇页：`← 目录` / `← 博客` / `⌂ 主页`
- 全部用相对路径，不写死 `http://127.0.0.1:...`
- 卡片、返回目录、上一篇/下一篇、iframe 正文都带 `?v=<buildId>`，避免旧缓存；
- 阅读页 slug 找不到时直接显示「找不到这篇 SQL 笔记」，不拿第一篇顶替。

## 文件夹视图（2026-12-23）

- 裸 `index.html` 默认从根目录开始逐层进入，只渲染当前层的文件夹与文件；文件夹卡只显示名字。
  `笔记` → `学习笔记存放地 / 回顾数据库 / dudainfo`，`查询` → 直接放 2 篇 SQL。
- 路由：`index.html#dir=<encodeURIComponent(完整相对路径)>`，路径分隔统一为 `/`；`#dir=` 是根目录。
  不存在的路径回退根目录并给提示；`#all` 是旧的「全部文档」。
- 面包屑 / 「← 上一级」/ `Esc` 回上层；浏览器后退、前进、刷新、复制地址都靠 hash 恢复层；
  层内滚动位置在站内 hash 后退时恢复。进入层后焦点到层标题，`#folderLive`（`aria-live="polite"`）
  报「已进入文件夹 …，N 个文件夹，M 篇文档」。
- 旧的 `?q=&area=&date=&year=&month=&day=` 打开时仍自动进「全部文档」并按旧规则筛选；
  `?v=` 只是缓存参数、单独出现不会触发旧视图。`?area=全部` 仍是全部 19 篇。
  旧视图点「文件夹」走 `index.html#dir=`（清掉旧查询并回根）。
- 文件夹里的文件卡链接：`view.html?v=<buildId>&from=<当前文件夹完整路径>#doc=<slug>`。
  `mysql-view.js` 用 `from` 决定「← 目录」/ `Esc` 的返回目标（`from=` 空串也算根层来源）；
  没有 `from` 的旧 `view.html#doc=…` 与静态 `doc-<id>.html` 的返回仍走 `index.html#all`。
  iframe 内正文聚焦时按 `Esc` 会转交给外层返回；顶部返回链接不可见（embed 模式隐藏顶栏）。
- `data.json` / `data.js` 只新增 `tree`：`{ name, path, folders, docs }`，`docs` 是 `data.docs` 的下标，
  从同一份已过 exclude 的 `docs.source` 派生，不复制正文，不加空目录。顶层按 `areaOrder`、
  二级按 `categoryOrder`、文件按 `noteOrder`，同层未配置时用 `Intl.Collator("zh-Hans-CN", { numeric: true })`。
  旧的 `docs` 字段、顺序、slug、sha1 id、`file`、`buildId` 全部不变；旧「全部文档」排序一字不动。
- 动效：进入层 200ms，只用 `transform` / `opacity`；`prefers-reduced-motion: reduce` 时不加动画类；
  390px 竖屏单列，无横向溢出，文件夹 / 标签 / 主题 / 上一级 / 面包屑等触控目标 ≥44px。
- 顺手修复：静态 doc 页脚上一篇/下一篇跨日期目录的相对链接（原来 2 条跨 `2026/11/10` ↔ `2026/11/17` 的链接指向不存在的同级文件）。

## SQL 能力

- 关键字、注释、字符串、数字、函数、运算符高亮
- 行号
- 一键复制原文
- 搜索标题/来源/注释
- 顶层分类 + 内层文件夹展示
- 目录跳转与上一篇/下一篇
- 深色/亮色主题
