# Node.js 笔记归档

这个目录只放归档配置和构建器，不改 `node.js` 下的 Markdown 原文。

## 一键构建

双击：

```text
构建笔记.bat
```

或运行：

```powershell
cd /d "D:\GitHub\my_web\内容文件夹\node.js"
node "共享配置\tools\build.mjs"
```

## 实现文档

- [2026-11-28 顶层分类与目录按钮](文档/2026-11-28-笔记归档分类与目录按钮.md)
- [笔记归档复刻指南（给其他对话）](文档/2026-11-28-笔记归档复刻指南.md)
- [2026-11-29 MySQL 重置筛选](文档/2026-11-29-MySQL-重置筛选.md)
- [MySQL 重置筛选复刻指南](文档/2026-11-29-MySQL-重置筛选-复刻指南.md)

## 输出

```text
node.js/html/
├─ index.html           目录页
├─ view.html            统一阅读界面
├─ data.json            数据索引
├─ data.js              阅读器数据
├─ content/             每篇正文数据
└─ doc-*.html           每篇 Markdown 的独立 HTML
```

## 数据来源路径

所有相对路径都以 **node.js** 为根目录。

每个逐篇 HTML 的顶层都有：

```html
<!-- source: 课堂/第三节课/第三节课-总结.md -->
<!-- source-root: node.js -->
```

`content/*.js` 顶层也有：

```js
// source: 课堂/第三节课/第三节课-总结.md
// source-root: node.js
```

`data.json` 顶层包含：

```json
{
  "sourceRoot": ".",
  "generatedFrom": "共享配置/配置.json",
  "docs": [
    { "source": "课堂/第三节课/第三节课-总结.md", "htmlFile": "doc-xxxx.html" }
  ]
}
```

## 分组规则

- **忽略**：`共享配置/`、`%SystemDrive%/`、`html/`，以及 `node.js` 根目录下的 `.md`
- **路径黑名单**：[`排除清单.txt`](排除清单.txt)（配置项 `excludeFile`，相对 node.js 根）；一行一个文件/目录路径，`#` 开头是注释。当前列出 `作业/期末/demo/`、`express_cms/`、`express_cms1/`、`simple-shop-admin/`；同一目录里的 `复习资料/` 和 `期末知识点总结.md` 正常归档
- **顶层分类**：`node.js` 下其余文件夹（`课堂` / `作业` / `模块总览` / `课件`）
- **内层分组**：顶层文件夹下的第一层文件夹名（一节课 / 一次作业）
- `.sql` 与其所在文件夹的 `.md` 放在同一组，卡片标签显示 `· SQL`
- 顶部筛选（chip）按顶层分类；内层文件夹在页面里直接分组展示

## 查询方式

- **多个关键词**：空格分隔，全部满足才算命中（AND）
- **精确短语**：用英文双引号，例如 `"学生 管理"`
- **字段查询**：
  - `date:2026-11-28`（按更新日期）
  - `cat:完整项目`（按内层文件夹，`folder:` 同义）
  - `type:sql` / `type:笔记`
  - `title:从零`（只搜标题）
  - `path:学生管理系统`（按源路径）
  - `area:课堂`（按顶层分类）
- **排除**：`-关键词`，例如 `-type:sql`
- **筛选器**：类型（全部/笔记/SQL）、日期（年/月/日三段，日只列实际有笔记的日期）、跳到某个分组、排序（文件夹/最近更新/标题）
- **网址查询**：`index.html?q=2026-11-28`、`index.html?group=第十二节课——完整项目`、`index.html?year=2026&month=11&day=28`、`index.html?date=today`
- 页面顶部「今天更新」按钮：一键只看当天更新的笔记

## 链接规则

- 目录卡片 → `view.html?v=<buildId>#doc=<slug>`
- 目录页 hero → `⌂ 网站主页`（`../../../index.html`）+ `← Node.js 博客`
- 阅读页顶栏 → `← 目录` / `← 博客` / `⌂ 主页` / 字号 / 打印 / 主题
- 单篇页顶部 → `← 目录` / `← 博客` / `⌂ 主页`
- Markdown 里指向 `.md` / `.sql` 的相对链接 → 自动改写成同一个阅读页链接，不会直接打开源文件
- 阅读页里「上一篇 / 下一篇」也带 `?v=<buildId>`，避免浏览器缓存旧页面

## 配置

编辑 `配置.json` 可改：

- `output`：输出目录，默认 `html`
- `home`：归档页返回的博客地址
- `exclude`：扫描时跳过的目录/文件

新增或修改 Markdown 后重新构建即可，不要手改 `html/` 里的生成文件。

## 文件夹浏览（2026-12-23，node.js 试点）

- 默认打开 `index.html`：从 node.js 根目录开始，只列出当前层的文件夹 / 文档；文件夹卡只显示文件夹名，**单击**进入下一层。
- 当前层路径写入地址 hash：`index.html#dir=<encodeURIComponent(完整相对路径)>`（根目录可用 `index.html#dir=`）；刷新、先前的后退/前进、Esc 回上层都会回到同层。
- 「文件夹」/「全部文档」是两种视图；`index.html#all` 或顶部的「全部文档」按钮回到旧的全部列表。旧查询参数（`q` / `group` / `area` / `type` / `date` / `year` / `month` / `day` / `sort`）仍自动进旧全部文档视图，不当作目录路径。
- 从文件夹点进 `view.html` 时链接带 `from=<目录>`；阅读页「← 目录」和 Esc 回**原文件夹层**（翻上一篇/下一篇也保留 from）。没有 from 的旧阅读链接，返回按钮回 `#all`，不强迫认新目录。
- 目录树从同一份已过排除规则的 `data.docs` 派生，写在 `data.json` / `data.js` 的 `tree` 字段（节点 `name/path/folders/docs`，`docs` 是 `data.docs` 的下标）；旧 `docs` 与其他字段未改，旧的 `view.html#doc=<slug>`、`doc-<hash>.html`、`content/...` 全保留。
- 设置页/旧筛选仍在「全部文档」里；文件夹视图默认不挂 104 张旧卡片，只渲染当前层。
