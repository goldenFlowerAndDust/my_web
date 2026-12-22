# Node.js 学习板块总览

> 更新：2026-12-21  
> 目录按「板块」组织：`课堂/` 是每节课的代码与笔记，`作业/` 是作业，`课件/` 是教材配套 PPT。  
> 第 1～9 节课和部分作业有 `*-总结.md`；第 10 节课以后以主题笔记、项目 README、学习进度为主，不再强求每节一份总结。

---

## 〇、当前进度速览

| 阶段 | 内容 | 当前状态 / 入口 |
|---|---|---|
| 基础篇 | 第 1～9 节课：模块、fs、JSON、Promise、HTTP、URL、动态页面 | 已有总结，见下方清单 |
| 数据库篇 | 第 10 节课 MySQL + 第四次作业 | 已学完 MySQL 连接池与 SQL 参数化；[作业 4 导航](作业/第四次作业/00-MySQL作业笔记导航.md) |
| Web 框架 | 第 11 节课 Express | 已有[全栈知识点串联复习](课堂/第十一节课——express/全栈知识点串联复习.md)与项目文件 |
| 完整项目 | 第 12 节课 学生管理系统 | 有 [项目 README](课堂/第十二节课——完整项目/学生管理系统/README.md)、工程文档、手把手步骤 |
| 文档数据库 | 第 13 节课 MongoDB | 进行中：已会连接、选库、建集合、`insertOne` / `insertMany`、基础 `updateOne`；下一步查询、游标、更新/删除、唯一索引 |
| 自学扩展 | HTTP 模块自学 | 已写 `抓取.js`，并整理 [HTTP 模块总览](自学/http模块自学/http模块-方法与属性总览.md) |
| 新课重开 | 哔哩哔哩学习-node.js | 刚开始 Buffer；[Buffer.md](哔哩哔哩学习-node.js/Buffer/Buffer.md) |

> 最近主线：**第 13 节课 MongoDB**。  
> 并行自学：**哔哩哔哩 Buffer**、**HTTP 模块**。

---

## 一、板块清单

| # | 板块 | 主题 | 入口文件 |
|---|---|---|---|
| 1 | 作业/第一次作业 | 环境验证，跑通第一个程序 | [第一次作业-总结.md](作业/第一次作业/第一次作业-总结.md) |
| 2 | 课堂/第二节课 | 模块化开发 + npm（moment） | [第二节课-总结.md](课堂/第二节课/第二节课-总结.md) |
| 3 | 课堂/第三节课 | fs 同步/异步读写 | [第三节课-总结.md](课堂/第三节课/第三节课-总结.md) |
| 4 | 课堂/第四节课 | JSON 规则 + 增删改查 | [第四节课-总结.md](课堂/第四节课——json文件规则-json文件增删改查/第四节课-总结.md) |
| 5 | 课堂/第五节课 | fs + path：目录、批量文件、改名、删除 | [第五节课-总结.md](课堂/第五节课——fs模块的path-创建目录文件，删除目录文件/第五节课-总结.md) |
| 6 | 课堂/第六节课 | Promise 与 async/await | [第六节课-总结.md](课堂/第六节课——异步执行扩展/第六节课-总结.md) |
| 7 | 课堂/第七节课 | http 模块、建服务器、文件下载 | [第七节课-总结.md](课堂/第七节课——HTTP模块/第七节课-总结.md) |
| 8 | 课堂/第八节课 | url 模块、解析与构造地址 | [第八节课-总结.md](课堂/第八节课——URL模块/第八节课-总结.md) |
| 9 | 课堂/第九节课 | HTTP+URL 把静态资源改成动态 | [第九节课-总结.md](课堂/第九节课——通过HTTP与URL模块，将静态资源改为动态资源/第九节课-总结.md) |
| 10 | 作业/第三次作业 | 异步读文件 + fetch 两种写法 | [第三次作业-总结.md](作业/第三次作业/第三次作业-总结.md) |
| 11 | 课堂/第十节课 | MySQL 模块：连接、查询、增删改查、回调/Promise | [第一次学习MySQL模块.md](课堂/第十节课——MySQL模块/第一次学习MySQL模块.md) |
| 12 | 课堂/第十一节课 | Express 并串起 HTML/CSS/JS/Node/MySQL | [全栈知识点串联复习.md](课堂/第十一节课——express/全栈知识点串联复习.md) |
| 13 | 课堂/第十二节课 | 学生管理系统完整项目 | [学生管理系统/README.md](课堂/第十二节课——完整项目/学生管理系统/README.md) |
| 14 | 课堂/第十三节课 | MongoDB：连接、集合、插入、更新、查询 | [第十三节课-MongoDB学习进度.md](课堂/第十三节课——mongodb/第十三节课-MongoDB学习进度.md) |
| 15 | 作业/第四次作业 | MySQL 连接池 + SQL 参数化查询 | [00-MySQL作业笔记导航.md](作业/第四次作业/00-MySQL作业笔记导航.md) |
| 16 | 自学/http模块自学 | 自写 HTTP 抓取脚本 + API 总结 | [抓取.js](自学/http模块自学/抓取.js)、[代码评判](自学/http模块自学/抓取.js-代码评判.md) |
| 17 | 哔哩哔哩学习-node.js | 新开自学项目（当前 Buffer） | [Buffer.md](哔哩哔哩学习-node.js/Buffer/Buffer.md) |

补充入口：

- 第九节课另有一份[排查报告.md](课堂/第九节课——通过HTTP与URL模块，将静态资源改为动态资源/排查报告.md)
- 第十二节课还有[工程文档.md](课堂/第十二节课——完整项目/学生管理系统/工程文档.md)、[从零到跑通-手把手步骤.md](课堂/第十二节课——完整项目/学生管理系统/从零到跑通-手把手步骤.md)

配套资料：

| 目录 | 用途 |
|---|---|
| [模块总览/README.md](模块总览/README.md) | Node 项目外部依赖清单与模块入口 |
| [共享配置/README.md](共享配置/README.md) | 笔记归档、共享 CSS/JS、截图与构建配置 |
| [html/index.html](html/index.html) | 笔记查看页/归档页面 |

---

## 二、学习路线（这 13 节课 + 自学是一条线）

```text
越往后越接近「一个真正的全栈网站」

① 环境      —— node 跑脚本                        （作业1）
② 组织      —— 模块化 + 第三方包                   （第2节）
③ 碰磁盘    —— fs 同步/异步读写                    （第3节）
④ 存数据    —— JSON 的规则与增删改查               （第4节）
⑤ 管文件    —— 目录、路径、批量、删除              （第5节）
⑥ 控时序    —— Promise / async-await               （第6节）
⑦ 对外服务  —— http.createServer、req/res          （第7节）
⑧ 解析请求  —— url、查询参数                       （第8节）
⑨ 连起来    —— 后端给 JSON、前端渲染（动态化）     （第9节）
⑩ 存进库    —— mysql2 连接池、SQL、参数化查询     （第10节 + 作业4）
⑪ 架接口    —— Express 路由、中间件、REST API      （第11节）
⑫ 做项目    —— 前端 + Express + MySQL 学生管理系统 （第12节）
⑬ 换数据库  —— MongoDB、集合、文档、游标           （第13节）
⑭ 再扩展    —— HTTP 模块细节、Buffer、二进制        （自学）
```

前半段是「本地文件 + Node 基础」，中段是「HTTP 服务」，后段是「数据库 + Web 框架 + 完整项目」。

---

## 三、知识地图（按能力归类，方便复习）

| 能力 | 涉及板块 | 核心 API |
|---|---|---|
| 模块系统 | 2、作业4 | `require` / `module.exports` / `import` / `export` / `.mjs` |
| 文件读写 | 3、4 | `readFile(Sync)` / `writeFile(Sync)` / `appendFile` / `unlink` |
| 目录与路径 | 5 | `mkdir` / `readdir` / `rename` / `rm` / `path.join` / `extname` |
| 数据格式 | 4、9 | `JSON.parse` / `JSON.stringify` |
| 异步 | 3、4、6、10、13 | 回调 → Promise → async/await |
| 网络 | 7、8、9、自学 HTTP | `http.createServer` / `req.url` / `new URL` / `http.get` |
| 前端渲染 | 9、11、12 | `fetch` / jQuery `$.ajax` / DOM / 模板字符串 |
| MySQL | 10、作业4 | `createConnection` / `createPool` / `query` / `execute` / 事务 |
| SQL 安全 | 作业4 | `?` / `:name` / `SET ?` / 参数化 / 防注入 |
| Web 框架 | 11、12 | Express 路由、中间件、`req` / `res` |
| 全栈项目 | 12 | 前端 → HTTP API → Express → MySQL |
| MongoDB | 13 | `MongoClient` / `db` / `collection` / `insertOne` / `insertMany` / `updateOne` / `find` |
| 二进制 | 哔哩哔哩 Buffer | `Buffer`、编码、字节长度 |

---

## 四、整体上最值得补的 5 件事

1. **MySQL 的“返回值/连接生命周期”要能脱口而出**：`rows` 与 `fields`、`affectedRows`、`insertId`、`release`/`end`、`query` vs `execute`。
2. **MongoDB 的查询与更新要动手补全**：`find().toArray()`、`findOne`、`$set`、`$inc`、`upsert`、`deleteOne`、唯一索引；下一步从进度文档的“查询实操”接着做。
3. **同步/异步不要靠感觉**：回调、Promise、async/await 是三种写法，不是三种执行速度；单连接不能并发，池才能多连接并行。
4. **全栈链路要能按顺序讲**：浏览器地址 → 静态页面 → `fetch` → Express 路由 → Service → MySQL → JSON 返回；第 11、12 节就是这条线。
5. **工程与安全底线**：`.env` 不进仓库、SQL 用占位符、HTML 回显要转义、`node_modules` 不提交、`path.join(__dirname, ...)` 比相对路径可靠。

---

## 五、几个贯穿全课程的坑

| 坑 | 暴露位置 | 正确做法 |
|---|---|---|
| 装了不存在的包（`npm i fs`） | 第 3 节 | `fs`/`path`/`http`/`url` 是内置模块 |
| 想用 `$` 却装了 `ajax` | 第 9 节 | `$` 来自 jQuery |
| 引了 `node_modules/*/src/...` | 第 9 节 | 引 `dist/` 的构建产物 |
| 相对路径依赖启动目录 | 第 5、9、12 节 | `path.join(__dirname, ...)` / 项目根路径 |
| 混用同步/异步导致顺序错乱 | 第 4、6 节 | 全同步或全异步，重要流程统一 await |
| 中文乱码/乱码文件名 | 第 4、9、12 节 | 统一 UTF-8，必要时 `decodeURIComponent` |
| 把单连接当池用 | 第 10 节、作业 4 | `createConnection` 没有 `getConnection`；池才有 |
| SQL 拼字符串 | 第 10 节、作业 4 | `?` + 数组 / `:name` + 对象 |
| `find()` 当数组用 | 第 13 节 | 返回游标，要 `.toArray()` 或 `findOne` |
| `insertMany` 传单个对象 | 第 13 节 | 第一参数必须是文档数组 |
| MongoDB 重复运行插入脚本 | 第 13 节 | 每次都会新增文档；要唯一索引/upsert/先查 |
| IDE 类型/语法误报 | 作业 4、第 13 节 | 以 `node` 运行结果为准；区分 mixin 类型问题与真正错误 |

---

## 六、待办 / 缺口

- `作业/第二次作业` 不存在，中间少了一次练习；
- `课堂/第八节课` 的代码只有一个小文件（`URL模块.js`），建议补：查询参数解析、`new URL()`、`URLSearchParams`；
- `课堂/第六节课` 只有讲义 docx 和总结，没有自己的练习代码，建议把第四节的回调嵌套改写成 async/await 存一份；
- `课件/` 是教材 PPT 与压缩包（二进制），未做文本总结；需要的话可以单独整理大纲；
- 第 13 节课 MongoDB 还停在“插入 + 基础更新”，下一步：`find`/游标、更新/删除全量操作、唯一索引、认证；
- 哔哩哔哩学习项目刚开始 Buffer，后续按视频小节继续；
- `html/` 目录是展示/归档资料，不是课程代码。

---

## 七、一句话

> 基础 9 节已经打通“文件 → HTTP → 动态页面”；第 10～12 节把 MySQL、Express 和学生管理系统串成了全栈；第 13 节开始 MongoDB；同时并行 HTTP/Buffer 自学。查笔记先看本页，再按板块入口进去。

更新时间：2026-12-21
