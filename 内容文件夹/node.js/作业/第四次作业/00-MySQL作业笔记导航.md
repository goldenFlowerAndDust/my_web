# MySQL 第四次作业笔记导航

> 读者：我自己  
> 项目：`D:\GitHub\my_web\内容文件夹\node.js\作业\第四次作业`  
> 用途：把三份知识笔记串成一条线，回答“先看什么、遇到问题看哪篇、某个知识点在哪一节”。

## 1. 三份笔记怎么分工

| 文档 | 负责什么 | 不负责什么 |
|---|---|---|
| [Node模块导入导出与mjs区别.md](Node模块导入导出与mjs区别.md) | CommonJS/ESM、`import`/`export`、`.mjs`/`.js`/`.cjs`、`require` | 连接池、SQL |
| [从第四次作业开始-MySQL连接池知识总览.md](从第四次作业开始-MySQL连接池知识总览.md) | Node 基础、`createConnection`/`createPool`、`getConnection`、`release`/`end`、事务、连接事件、连接排错 | SQL 注入、占位符细节 |
| [MySQL参数化查询与SQL注入.md](MySQL参数化查询与SQL注入.md) | `?`/`:name`/`SET ?`、INSERT/UPDATE/DELETE、批量插入、返回对象、`insertId`、`IN`、自增、输出/IDE | 连接池生命周期 |
| [问题记录.md](问题记录.md) | 提问流水账、错误现场、排查过程 | 不推荐通读，只当历史档案 |

一句话：

```text
模块怎么加载 → 连接怎么建立/归还 → SQL 怎么写安全 → 结果怎么读/查回
```

---

## 2. 推荐阅读路线

### 路线 A：第一次学（从零到能跑）

1. [Node 模块文档](Node模块导入导出与mjs区别.md) 第 1～7 章  
   先搞清 `.mjs`、`import`/`export`、`require`。

2. [连接池文档](从第四次作业开始-MySQL连接池知识总览.md) 第 1～5 章  
   看全景、最小可运行、`createPool`、`getConnection`、`release`/`end`。

3. [SQL 文档](MySQL参数化查询与SQL注入.md) 第 1～7 章  
   看注入、`?`、`:name`、`SET ?`、INSERT/UPDATE/DELETE、批量插入。

4. [SQL 文档](MySQL参数化查询与SQL注入.md) 第 8～10 章  
   看 `insertId`、查回整行、`IN`、UPDATE/DELETE 返回、输出/IDE。

### 路线 B：遇到报错

1. 连接问题：[连接池文档](从第四次作业开始-MySQL连接池知识总览.md) 第 6～8 章  
   `ECONNREFUSED`、`PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED`、库/表不存在。

2. 池/连接释放问题：[连接池文档](从第四次作业开始-MySQL连接池知识总览.md) 第 5 章  
   `getConnection`、`release`、`end`、事务。

3. SQL/占位符问题：[SQL 文档](MySQL参数化查询与SQL注入.md) 第 3～7 章  
   `?`、`:name`、`SET ?`、参数不匹配、批量插入。

4. 返回值/结果问题：[SQL 文档](MySQL参数化查询与SQL注入.md) 第 8～10 章  
   `affectedRows`、`insertId`、`rows`、`fields`、`IN`。

5. IDE 红/黄：[连接池文档](从第四次作业开始-MySQL连接池知识总览.md) 第 9 章 + [SQL 文档](MySQL参数化查询与SQL注入.md) 第 10 章。

### 路线 C：复习/自测

- [连接池文档](从第四次作业开始-MySQL连接池知识总览.md) 第 10～12 章：自测、速查、下一步。
- [SQL 文档](MySQL参数化查询与SQL注入.md) 第 12～14 章：自测、速查、总结。
- [Node 模块文档](Node模块导入导出与mjs区别.md) 第 12～13 章：自测、总结。

---

## 3. 概念链路

```text
Node 模块系统
  .mjs / "type": "module"
  import / export
        ↓
mysql2/promise
  createConnection()  → 单连接
  createPool()        → 连接池
        ↓
连接池
  pool.query()        → 自动借还
  pool.getConnection()→ 手动借
  conn.release()      → 归还
  pool.end()          → 关闭池
        ↓
SQL
  ? + 数组
  :name + 对象
  SET ? + 对象
        ↓
执行结果
  SELECT        → rows 数组 + fields 元数据
  INSERT        → ResultSetHeader（affectedRows/insertId）
  UPDATE/DELETE → ResultSetHeader（affectedRows）
        ↓
查回/输出
  insertId → WHERE id = ?
  students_id → WHERE students_id IN (?, ?)
  JSON.stringify / console.table
```

---

## 4. 主题索引

| 主题 | 看哪里 |
|---|---|
| `import` / `export` 默认、具名、别名 | [Node 模块文档](Node模块导入导出与mjs区别.md) 第 5 章 |
| 为什么用 `.mjs`，`.js` 怎么用 import | [Node 模块文档](Node模块导入导出与mjs区别.md) 第 6～7 章 |
| `require` 和 `import` 的选择 | [Node 模块文档](Node模块导入导出与mjs区别.md) 第 3～4、7 章 |
| `__dirname`、`require` 在 ESM 里怎么办 | [Node 模块文档](Node模块导入导出与mjs区别.md) 第 8 章 |
| 项目文件各自作用 | [连接池文档](从第四次作业开始-MySQL连接池知识总览.md) 第 2 章 |
| 最小可运行连接池 | [连接池文档](从第四次作业开始-MySQL连接池知识总览.md) 第 3 章 |
| `createConnection` 与 `createPool` | [连接池文档](从第四次作业开始-MySQL连接池知识总览.md) 5.2 |
| `pool.query` 与 `getConnection` | [连接池文档](从第四次作业开始-MySQL连接池知识总览.md) 5.3 |
| `release` 和 `end` | [连接池文档](从第四次作业开始-MySQL连接池知识总览.md) 5.4 |
| 事务 | [连接池文档](从第四次作业开始-MySQL连接池知识总览.md) 5.5 |
| `connection`/`acquire`/`release`/`enqueue` 事件 | [连接池文档](从第四次作业开始-MySQL连接池知识总览.md) 5.9 |
| 连接链路排查 | [连接池文档](从第四次作业开始-MySQL连接池知识总览.md) 第 6、8 章 |
| 环境变量 `.env` | [连接池文档](从第四次作业开始-MySQL连接池知识总览.md) 第 7 章 |
| WebStorm 的 `getConnection(): void` / `end()` 非 Promise | [连接池文档](从第四次作业开始-MySQL连接池知识总览.md) 9.2～9.3 |
| SQL 注入是什么 | [SQL 文档](MySQL参数化查询与SQL注入.md) 第 2 章 |
| `?` + 数组 | [SQL 文档](MySQL参数化查询与SQL注入.md) 第 3 章 |
| `:name` + 对象，`namedPlaceholders` | [SQL 文档](MySQL参数化查询与SQL注入.md) 第 4 章 |
| `SET ?` 对象展开 | [SQL 文档](MySQL参数化查询与SQL注入.md) 第 5 章 |
| `SET` 与 `WHERE` 的区别/顺序 | [SQL 文档](MySQL参数化查询与SQL注入.md) 5.3～5.6 |
| `VALUES (?)` / `WHERE ?` / `LIKE ?` 传对象的坑 | [SQL 文档](MySQL参数化查询与SQL注入.md) 5.2 |
| INSERT / UPDATE / DELETE 结构 | [SQL 文档](MySQL参数化查询与SQL注入.md) 第 6 章 |
| 批量插入 | [SQL 文档](MySQL参数化查询与SQL注入.md) 第 7 章 |
| `affectedRows`、`insertId`、`changedRows` | [SQL 文档](MySQL参数化查询与SQL注入.md) 第 8～9 章 |
| 多行插入的 `insertId` | [SQL 文档](MySQL参数化查询与SQL注入.md) 8.4 |
| 按 id / `students_id` 查回 | [SQL 文档](MySQL参数化查询与SQL注入.md) 8.5～8.8 |
| 动态 `IN (?, ?)` | [SQL 文档](MySQL参数化查询与SQL注入.md) 8.7 |
| `INSERT IGNORE` 的坑 | [SQL 文档](MySQL参数化查询与SQL注入.md) 8.3、8.8 |
| AUTO_INCREMENT 为什么不连续 | [SQL 文档](MySQL参数化查询与SQL注入.md) 8.9 |
| UPDATE 为什么没有 insertId | [SQL 文档](MySQL参数化查询与SQL注入.md) 第 9 章 |
| DELETE 为什么不返回被删行 | [SQL 文档](MySQL参数化查询与SQL注入.md) 9.3 |
| 对象数组输出 `[object Object]` | [SQL 文档](MySQL参数化查询与SQL注入.md) 10.1 |
| `JSON.stringify` / `JSON.parse` | [SQL 文档](MySQL参数化查询与SQL注入.md) 10.2 |
| WebStorm 的 `query`/`execute` 弱警告 | [SQL 文档](MySQL参数化查询与SQL注入.md) 10.3 |
| WebStorm 对 `SET ?` 报 SQL 语法错 | [SQL 文档](MySQL参数化查询与SQL注入.md) 10.4 |
| 常见错误速查 | [SQL 文档](MySQL参数化查询与SQL注入.md) 第 11 章 |

---

## 5. 按问题查

| 你遇到的现象 | 先看 |
|---|---|
| `Cannot use import statement outside a module` | Node 模块文档 6.4、10.1 |
| `does not provide an export named 'default'` | Node 模块文档 10.2 |
| `require is not defined` | Node 模块文档 10.4 |
| `pool.getConnection is not a function` | 连接池文档 5.2、9.1 |
| `conn.getConnection is not a function` | 连接池文档 5.2 |
| `Pool is closed` | 连接池文档 5.4、6.5 |
| 借了连接没还，池满 | 连接池文档 5.4、10.4 |
| `ECONNREFUSED` | 连接池文档 6.2、6.5 |
| `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED` | 连接池文档 6.3、6.5 |
| `Bind parameters must be array...` | SQL 文档 3.3、11 |
| `Unknown column 'xxx'` | SQL 文档 3.4 |
| `WHERE id = insertID` 报未知列 | SQL 文档 8.6；第 11 章速查 |
| 多行 execute 参数不匹配 | SQL 文档 7.5 |
| `IN ()` 语法错误 | SQL 文档 8.7 |
| `[object Object]` | SQL 文档 10.1 |
| `insertId` 为 0 | SQL 文档 8.3、8.6 |
| `UPDATE` 拿不到被改 id | SQL 文档 第 9 章 |
| IDE 的 `pool.end()` 被标非 Promise | 连接池文档 9.2 |
| IDE 的 `SET ?` 红叉 | SQL 文档 10.4 |

---

## 6. 代码文件与笔记的对应

| 代码/配置 | 对应笔记 |
|---|---|
| `题目-模块mysq-练习建立连接池l.mjs` | 连接池文档 3.1、5.2～5.4；Node 模块文档 6、9 |
| `真正作业题目.mjs` | 连接池文档 3.2～3.4；SQL 文档 3～10 |
| `.env` | 连接池文档 第 7 章 |
| `package.json` | Node 模块文档 6、7 |
| `问题记录.md` | 历史排查，不必按顺序读 |

---

## 7. `问题记录.md` 怎么用

它很大，是逐次提问的原始记录，不是教程。

推荐用法：

1. 先按本页“主题索引/按问题查”定位知识文档；
2. 知识文档解决不了，再去 `问题记录.md` 搜关键词；
3. 不要从头读到尾。

---

## 8. 维护规则

以后再有新问题：

1. 原问题、错误信息、排查过程 → 追加到 `问题记录.md`；
2. 可复用的知识 → 更新对应主题文档；
3. 如果新增主题，在本页第 4 节加一行索引；
4. 不把同一段知识复制到三份文档里，最多放一个“详见”链接。

主题归属：

```text
模块/加载/import/export/.mjs → Node 模块文档
连接/池/事件/事务/release/end → 连接池文档
SQL/占位符/插入/结果/IN/自增 → SQL 文档
```

---

## 9. 一句话

> 先看本页选路线，再按主题跳转；模块、连接池、SQL 三份笔记各管一段，`问题记录.md` 只当历史档案。

更新时间：2026-12-08
