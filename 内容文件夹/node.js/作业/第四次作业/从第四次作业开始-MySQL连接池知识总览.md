# 从第四次作业开始：MySQL 连接池知识总览

> 读者：我自己
> 项目：`D:\GitHub\my_web\内容文件夹\node.js\作业\第四次作业`
> 用途：把这个项目用到的知识串成一张图，从「能跑」到「知道为什么能跑」。
> 说明：这是学习总览，不是问题流水账；每次提问的排查记录在 `问题记录.md`。

---

## 0. 先看全景

这个项目只做一件事：

> **用 Node.js 连接 MySQL，拿连接池查询 `students` 表，并把结果打印出来。**

数据流：

```text
真正作业题目.mjs
  ↓ import
题目-模块mysq-练习建立连接池l.mjs
  ↓ 读取 .env
mysql2.createPool()
  ↓ 惰性连接
MySQL80（127.0.0.1:3306）
  ↓ 认证
student_app 数据库
  ↓ SQL
students 表
  ↓
rows 返回给 Node
```

一句话：

> **Node 负责发 SQL，MySQL 负责执行，mysql2 负责两者之间的连接和协议。**

---

## 1. 项目文件各管什么

```text
第四次作业\
├─ .env
├─ package.json
├─ package-lock.json
├─ node_modules\
├─ 题目-模块mysq-练习建立连接池l.mjs
├─ 真正作业题目.mjs
├─ 问题记录.md
└─ 从第四次作业开始-MySQL连接池知识总览.md
```

| 文件 | 作用 |
|---|---|
| `.env` | 数据库地址、端口、用户、密码、库名 |
| `package.json` | 声明依赖 `mysql2` |
| `node_modules/` | 实际安装的 mysql2 |
| `题目-...mjs` | 建连接池，默认导出 |
| `真正作业题目.mjs` | 导入池，执行查询，打印结果 |
| `问题记录.md` | 每次问题的排查记录 |
| 本文 | 知识总和 |

---

## 2. 正确代码的最终形态

### 2.1 连接池模块

```js
// 题目-模块mysq-练习建立连接池l.mjs
import mysql2 from 'mysql2/promise'
import path from 'node:path'

try {
  process.loadEnvFile(path.join(import.meta.dirname, '.env'))
} catch {
  console.log('没有找到 .env 文件')
}

const pool = mysql2.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_NAME || 'student_app',

  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  allowPublicKeyRetrieval: true, // 只建议本地开发
  dateStrings: true,
})

export default pool
```

### 2.2 查询脚本

```js
// 真正作业题目.mjs
import pool from './题目-模块mysq-练习建立连接池l.mjs'

try {
  const [rows] = await pool.query('SELECT * FROM students')
  console.log(rows)
} catch (err) {
  console.error(err.message)
} finally {
  await pool.end()
}
```

### 2.3 如果题目要求用 getConnection

```js
const conn = await pool.getConnection()

try {
  const [rows] = await conn.query('SELECT * FROM students')
  console.log(rows)
} finally {
  conn.release()
}

await pool.end()
```

区别：

- `pool.query()`：自动借连接、执行、归还；
- `pool.getConnection()`：手动借，必须 `release()`。

---

## 3. 知识树

```text
Node.js
├─ 模块系统
│  ├─ CommonJS（require / module.exports）
│  └─ ESM（import / export）
│     ├─ default
│     ├─ named
│     ├─ namespace
│     └─ top-level await
├─ 异步
│  ├─ Promise
│  ├─ async / await
│  └─ try / catch / finally
├─ 作用域
│  ├─ 块级作用域
│  └─ 模块顶层绑定
└─ 环境变量
   ├─ process.env
   ├─ loadEnvFile
   └─ .env

mysql2
├─ 回调 API（mysql2）
├─ Promise API（mysql2/promise）
├─ createConnection：单连接
├─ createPool：连接池
├─ pool.query：自动借还
├─ pool.getConnection：手动借还
├─ release / end
└─ 事务

MySQL
├─ 服务与端口
├─ 认证插件
├─ 数据库
├─ 表
└─ SQL
```

---

## 4. Node.js / JavaScript

### 4.1 CommonJS 与 ESM

| | CommonJS | ESM |
|---|---|---|
| 文件 | `.js`（package 无 `type`） | `.mjs`，或 `.js` + `"type": "module"` |
| 导入 | `require()` | `import` |
| 导出 | `module.exports` | `export` |
| 顶层 await | 不支持 | 支持 |
| 加载时机 | 运行时 | 静态解析 + 运行时 |

学生管理系统的 `示例/db.js` 是 CommonJS：

```js
const mysql = require('mysql2/promise')
module.exports = pool
```

第四次作业是 ESM：

```js
import mysql2 from 'mysql2/promise'
export default pool
```

`.mjs` 不管 `package.json` 怎么写，都按 ESM 处理。

### 4.2 import / export

#### 默认导出

```js
export default pool
```

导入名随便取：

```js
import pool from './x.mjs'
import DB from './x.mjs'
```

默认导出的名字固定是 `default`，导入时只是起本地别名。

#### 具名导出

```js
export { pool }
export { createPool as pool }
```

导入必须对名字：

```js
import { pool } from './x.mjs'
```

可以改名：

```js
import { pool as db } from './x.mjs'
```

#### 默认 + 具名共存

```js
export default pool
export { pool as namedPool }
```

```js
import pool, { namedPool } from './x.mjs'
```

不冲突。

#### 命名空间

```js
import * as mod from './x.mjs'

mod.pool
mod.default
```

#### 一个常见错误

```js
export { connection as conn }
```

这是具名导出，不是默认导出。

```js
import DB from './x.mjs' // 错：没有 default
import { conn } from './x.mjs' // 对
```

### 4.3 Promise / async / await

```js
const [rows] = await pool.query('SELECT ...')
```

`pool.query()` 返回 Promise；`await` 等它完成，拿到 `[rows, fields]`。

`async` 函数一定返回 Promise：

```js
async function f() {
  return 1
}

f() // Promise<1>
```

### 4.4 try / catch / finally

```js
try {
  // 可能出错的代码
} catch (err) {
  // 接住错误
} finally {
  // 无论成功失败都执行
}
```

`finally` 的时机：

- 离开 `try` / `catch` 时执行；
- 等的是 `await`，不是所有异步任务；
- `return` / `throw` 也会触发；
- `process.exit()` 不保证触发。

### 4.5 作用域

```js
try {
  const connection = ...
}

export { connection as conn } // 错：connection 只在 try 块里
```

`const` / `let` 是块级作用域。

要导出，声明在模块顶层：

```js
let connection

try {
  connection = ...
} catch (err) {
  throw err
}

export { connection as conn }
```

更推荐直接导出池：

```js
const pool = mysql2.createPool(...)
export default pool
```

### 4.6 顶层不能 return

模块顶层不能写：

```js
return connection // 错
```

只能：

- `export`；
- 包成函数，在函数里 `return`；
- 导出 Promise/结果对象。

---

## 5. mysql2

### 5.1 回调 API 与 Promise API

| | `mysql2` | `mysql2/promise` |
|---|---|---|
| 风格 | 回调 | Promise / async-await |
| 导入 | `require('mysql2')` | `import mysql2 from 'mysql2/promise'` |
| 查询 | `query(sql, cb)` | `await query(sql)` |
| 本项目 | 不用 | 用这个 |

> WebStorm 有时会把 `mysql2/promise` 的类型认成回调版，显示 `void`；运行时仍是 Promise。详见第 9 节。

### 5.2 createConnection 与 createPool

| | `createConnection` | `createPool` |
|---|---|---|
| 本质 | 一根连接 | 连接池管理器 |
| 连接时机 | 调用时立即连 | 第一次 query/getConnection 才连 |
| 数量 | 1 | 最多 `connectionLimit` |
| 并发 | 排队 | 多连接并行 |
| 释放 | `conn.end()` | `conn.release()` / `pool.end()` |
| 适合 | 脚本、单连接 | Web 服务、并发 |

### 5.3 pool.query 与 pool.getConnection

```js
// 自动借还
const [rows] = await pool.query('SELECT * FROM students')
```

```js
// 手动借还
const conn = await pool.getConnection()
try {
  const [rows] = await conn.query('SELECT * FROM students')
} finally {
  conn.release()
}
```

什么时候必须 `getConnection()`：

- 事务；
- 需要同一个连接上的会话状态；
- 临时表；
- 多条语句必须共用一个会话。

普通查询用 `pool.query()` 就够了。

### 5.4 release 与 end

| 方法 | 作用 |
|---|---|
| `conn.release()` | 把借出的连接还给池 |
| `pool.end()` | 关闭整个池 |
| `conn.end()` | 关闭一根独立连接 |

`pool.end()` 之后池不能再用，后续查询会报 `Pool is closed`。

一次性脚本：

```js
try {
  await pool.query(...)
} finally {
  await pool.end()
}
```

Web 服务：

```js
// 启动建池，请求只 query
// 进程退出时 pool.end()
```

### 5.5 事务

```js
const conn = await pool.getConnection()

try {
  await conn.beginTransaction()
  await conn.query('UPDATE ...')
  await conn.query('INSERT ...')
  await conn.commit()
} catch (err) {
  await conn.rollback()
  throw err
} finally {
  conn.release()
}
```

事务必须同一根连接。

### 5.6 连接池配置

| 配置 | 含义 | 常见值 |
|---|---|---|
| `connectionLimit` | 最多同时几根连接 | 10 |
| `waitForConnections` | 池满是否排队 | true |
| `queueLimit` | 最多排多少个 | 0（不限）/ 50 |
| `allowPublicKeyRetrieval` | 是否允许取 RSA 公钥 | 本地 true |
| `dateStrings` | 日期按字符串返回 | true |
| `waitForConnections` 默认 | true | |
| `connectionLimit` 默认 | 10 | |
| `queueLimit` 默认 | 0 | |

注意：

- `connectionLimit: 0` 在 mysql2 里表示**不限制连接数**，不是 0 根；
- `queueLimit: 0` 表示等待队列不限制长度；
- `allowPublicKeyRetrieval: true` 只建议本地/可信内网。

---

## 6. MySQL

### 6.1 连接链路

```text
1. 服务是否启动：MySQL80
2. 端口是否监听：127.0.0.1:3306
3. 账号密码是否正确
4. 认证插件是否允许
5. 数据库是否存在
6. 表是否存在
7. SQL 是否正确
```

按这个顺序排查，不要一上来就怀疑代码。

### 6.2 服务与端口

```powershell
Get-Service MySQL80
net start MySQL80
```

检查端口：

```powershell
Get-NetTCPConnection -LocalPort 3306 -State Listen
```

`ECONNREFUSED` 通常就是：

- 服务没启动；
- 端口不对；
- 地址不对。

### 6.3 认证插件

MySQL 8 默认：

```text
caching_sha2_password
```

非 TLS 连接下，mysql2 需要 RSA 公钥。

报错：

```text
PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED
```

解决：

```js
allowPublicKeyRetrieval: true
```

只建议本地开发；生产用 TLS 或 `serverPublicKey`。

### 6.4 数据库与表

`.env`：

```text
DB_NAME=student_app
```

确认表：

```sql
SHOW TABLES LIKE 'students';
SELECT * FROM students LIMIT 1;
```

### 6.5 常见错误对照

| 错误 | 常见原因 | 解决 |
|---|---|---|
| `ECONNREFUSED` | MySQL 没启动/端口错 | 启动 MySQL80，查端口 |
| `ER_ACCESS_DENIED_ERROR` | 用户/密码错 | 查 `.env`、授权 |
| `ER_BAD_DB_ERROR` | 库名错 | 查 `DB_NAME` |
| `ER_NO_SUCH_TABLE` | 表名错/没建表 | 执行建表 SQL |
| `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED` | MySQL 8 认证 | `allowPublicKeyRetrieval: true` |
| `Pool is closed` | 已 `pool.end()` | 不要复用已关闭的池 |
| `Can't add new command when connection is in closed state` | 连接已关闭还继续用 | 先 release/不要提前 end |
| `getConnection is not a function` | 把单连接当池 | 用 `createPool` |
| `does not provide an export named 'default'` | 默认导入具名导出 | 改具名导入或加 default |
| `Missing catch or finally after try` | try 没闭合 | 补 catch/finally |
| `number is not defined` | 拼写错误 | `Number` |

---

## 7. 环境变量

### 7.1 加载

```js
import path from 'node:path'

try {
  process.loadEnvFile(path.join(import.meta.dirname, '.env'))
} catch {
  console.log('没有找到 .env 文件')
}
```

- `import.meta.dirname`：当前模块目录；
- `process.loadEnvFile`：Node 20.12+ 可用；
- 加载后，`.env` 的键写入 `process.env`。

另一种方式：

```powershell
node --env-file=.env server.js
```

学生管理系统的 `db.js` 就是用这种，自己不加载 `.env`。

### 7.2 键名区分大小写

```text
DB_PASSWORD=xxx
```

代码必须：

```js
process.env.DB_PASSWORD
```

写成 `DB_password` 会读到 `undefined`。

### 7.3 兜底值

```js
const database = process.env.DB_NAME || 'student_app'
```

兜底值要和实际库名一致，否则 `.env` 丢失时会连错库。

### 7.4 安全

- `.env` 不提交；
- 密码不写死在代码；
- `.env.example` 只放键名和示例值；
- 生产用环境变量或密钥管理。

---

## 8. 调试顺序

遇到连接问题，按顺序：

1. MySQL80 是否 Running；
2. 3306 是否 Listen；
3. `.env` 的 host/port/user/password/database；
4. 是否报认证插件错误；
5. 库是否存在；
6. 表是否存在；
7. SQL 是否正确；
8. 池是否被提前 `end()`；
9. 连接是否忘记 `release()`。

命令：

```powershell
Get-Service MySQL80
Get-NetTCPConnection -LocalPort 3306 -State Listen
```

最小查询：

```js
const [rows] = await pool.query('SELECT 1 AS ok')
console.log(rows)
```

先证明连接，再查业务表。

---

## 9. 这个项目踩过的坑

| 现象 | 根因 | 教训 |
|---|---|---|
| `number is not defined` | `number` 拼错 | 内置是 `Number` |
| `Export 'connection' is not defined` | `const` 在 try 块里 | 模块顶层先声明 |
| `does not provide export named 'default'` | 具名导出被默认导入 | 分清 default / named |
| `Missing catch or finally` | try 没闭合 | try 必须配 catch/finally |
| `DB_password` 读不到 | 键名大小写 | env 键区分大小写 |
| `ECONNREFUSED` | MySQL80 没启动 | 先查服务/端口 |
| `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED` | MySQL 8 认证 | 本地开 `allowPublicKeyRetrieval` |
| `getConnection` 返回值像 void | WebStorm 类型误判 | 运行时是连接对象 |
| `DB.end()` 被标非 Promise | IDE 认成回调版 Pool | 运行时是 Promise |
| `connectionLimit: 0` | 误以为 0 根 | 实际是不限制，建议 10 |
| 借了连接没 release | 池被占住 | `getConnection` 必须 release |
| 每次查询都 end | 池被关闭 | 池只在最外层结束 |

### WebStorm 类型误判的根因

`mysql2` 的 `package.json`：

```json
"typings": "typings/mysql/index",
"exports": {
  "./promise": "./promise.js"
}
```

`./promise` 子路径没有声明 `types` 条件。WebStorm 解析值时走根类型（回调版），解析 JSDoc 时走 `promise.d.ts`（Promise 版），于是显示 `void` / 非 Promise。

解决：

```js
const pool = /** @type {import('mysql2/promise').Pool} */ (
  mysql2.createPool({...})
)
```

以运行时为准：

```js
conn.constructor.name // PromisePoolConnection
typeof pool.end()     // object（Promise）
```

---

## 10. 设计原则

1. **一个项目只建一个池**，不要每个请求 createPool。
2. **普通查询用 `pool.query`**，需要事务/会话才 `getConnection`。
3. **借了连接必须 release**，放在 `finally`。
4. **池只在最外层 end**，不要每个查询 end。
5. **配置进 `.env`**，不写死密码。
6. **错误分层处理**：连接错误、认证错误、SQL 错误分开看。
7. **命名准确**：`pool` 是池，`conn` 是连接，`DB` 太模糊。
8. **先 `SELECT 1` 验证连接**，再查业务表。
9. **IDE 类型提示不等于运行时**，以实际执行结果为准。
10. **学习记录和问题记录分开**：本文是知识总览，`问题记录.md` 是排查流水账。

---

## 11. 自测题

先自己回答，再看后面答案。

1. `createConnection` 和 `createPool` 最大区别是什么？
2. `pool.query()` 需要手动 `release()` 吗？
3. `pool.getConnection()` 后必须做什么？
4. `pool.end()` 和 `conn.release()` 的区别？
5. 为什么不能在每个查询函数里 `pool.end()`？
6. `connectionLimit: 0` 表示什么？
7. `waitForConnections: false` 时池满会怎样？
8. `queueLimit: 0` 表示什么？
9. `allowPublicKeyRetrieval` 是做什么的？
10. `ECONNREFUSED` 一般是什么原因？
11. `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED` 怎么解决？
12. 默认导入和具名导入的区别？
13. `export default` 和 `export { pool }` 能共存吗？
14. `finally` 会等没有 `await` 的异步任务吗？
15. 为什么 `try` 里的 `const connection` 不能直接 `export`？
16. 事务为什么必须用同一个连接？
17. `pool.query()` 和 `conn.query()` 的区别？
18. `.env` 的 `DB_password` 和 `DB_PASSWORD` 一样吗？
19. WebStorm 显示 `getConnection(): void`，代码一定错吗？
20. 连接成功后第一句验证 SQL 写什么？

### 答案

1. 单连接 vs 连接池。
2. 不需要，自动借还。
3. `release()` 归还。
4. `end()` 关整个池，`release()` 还一根连接。
5. 池被关闭，后续查询失败。
6. 不限制连接数，不是 0 根。
7. 立刻报错，不排队。
8. 等待队列不限长度。
9. 允许 MySQL 8 认证时取 RSA 公钥，本地开发用。
10. MySQL 没启动/端口错。
11. 加 `allowPublicKeyRetrieval: true`，或 TLS/公钥。
12. 默认名自由，具名要对名字，可用 `as` 改名。
13. 能，一个 default + 多个 named。
14. 不会，只等 `await`。
15. `const` 是块级作用域，export 要模块顶层绑定。
16. 事务是连接级状态。
17. `pool.query` 自动借还；`conn.query` 用当前借出的连接。
18. 不一样，环境变量区分大小写。
19. 不一定，可能是 IDE 类型误判；看运行时。
20. `SELECT 1 AS ok`。

---

## 12. 速查卡

### 建池

```js
const pool = mysql2.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_NAME || 'student_app',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  allowPublicKeyRetrieval: true,
  dateStrings: true,
})

export default pool
```

### 查询

```js
const [rows] = await pool.query('SELECT * FROM students')
```

### 手动连接

```js
const conn = await pool.getConnection()
try {
  const [rows] = await conn.query('SELECT ...')
} finally {
  conn.release()
}
```

### 事务

```js
const conn = await pool.getConnection()
try {
  await conn.beginTransaction()
  await conn.query('UPDATE ...')
  await conn.commit()
} catch (err) {
  await conn.rollback()
  throw err
} finally {
  conn.release()
}
```

### 关闭

```js
await pool.end()
```

### 启动 MySQL

```powershell
net start MySQL80
```

### 验证连接

```js
await pool.query('SELECT 1 AS ok')
```

---

## 13. 下一步可以学什么

- 用 Express 包一层 REST API；
- 参数化查询 `?` 防 SQL 注入；
- 事务实战：转账/批量插入；
- 连接池监控：`pool.pool._allConnections` 等内部状态；
- 配置校验：启动时检查必需环境变量；
- 优雅退出：`SIGINT` 时先关 HTTP，再 `pool.end()`；
- 测试：用测试库和独立配置；
- 部署：TLS、密钥管理、连接数规划。

---

## 14. 一句话总结

> **Node 用 ESM 组织代码，用 async/await 控制流程；mysql2 用 createPool 管理连接，用 pool.query 自动借还；MySQL 要先启动服务、通过认证、找对库和表；池在最外层 end，连接用完 release。**

---

## 15. 当天最后补充：release / end 与 IDE 弱警告

### 15.1 release 释放的到底是什么

`release()` 不是“释放内存/关闭连接”，而是：

> **把连接的使用权还给池，让池里的这个位置可以再次借给别人。**

`connectionLimit: 10` 表示最多 10 个并发位置：

```text
10 根都在用 → 池满
release() 一根 → 空出一个位置
下一个请求 → 可以借到
```

所以：

- `release()` 让可用连接数 +1；
- 连接不关闭；
- socket 还开着；
- 内存不立即释放；
- 连接等待复用。

这也是为什么 `release()` 后 MySQL 的 `SHOW PROCESSLIST` 里还能看到连接——正常，不是没删干净。

### 15.2 end 关闭的是什么

```js
await pool.end()
```

- 关闭池里所有连接；
- 池进入关闭状态；
- 后续查询报 `Pool is closed`；
- 池对象本身要等 GC，不会立刻从内存消失。

`pool.end()` 是异步的，必须 `await`。

### 15.3 为什么感觉“删不干净”

| 现象 | 原因 |
|---|---|
| release 后 MySQL 里还有连接 | release 不关闭，连接在池里等复用 |
| end 后还有连接 | 没 await；或还有别的进程/池 |
| 连接没释放就 end | end 会强制关闭，可能打断查询/事务 |
| JS 对象还在 | GC 还没回收，不代表连接没关 |

`pool.end()` **不会等所有连接 release 完再关**，它会遍历池里的连接并关闭；所以更要注意顺序：

```js
const conn = await pool.getConnection()

try {
  ...
} finally {
  conn.release()
}

await pool.end()
```

先还，再关，语义和错误处理都更干净。

### 15.4 `PoolConnection.query` 的弱警告

WebStorm 能识别：

```js
const conn: PoolConnection = await DB.getConnection()
```

但 `conn.query` 有弱警告：

```text
未解析的函数或方法 query()
```

原因：

- `release()` 是 `PoolConnection` 直接声明的；
- `query()` 是通过 `QueryableBase` 泛型 mixin 继承的；
- WebStorm 的 JS 类型引擎解析不了这个 mixin。

运行时 `conn.query` 是存在的，不影响执行。

处理：

```js
const conn = await DB.getConnection()

try {
  // noinspection JSUnresolvedFunction
  const [rows] = await conn.query('SELECT * FROM students')
  console.log(rows)
} finally {
  conn.release()
}

await DB.end()
```

或者普通查询直接用：

```js
const [rows] = await DB.query('SELECT * FROM students')
```

### 15.5 `DB.end()` 被标成非 Promise

WebStorm 有时把 `DB` 认成回调版 `mysql2.Pool`，显示：

```text
Pool.end(callback?): void
```

但运行时 `DB.end()` 返回 Promise，`await` 是合法的。

原因是 `mysql2` 的 `./promise` 子路径没有在 `exports` 里声明 `types`，IDE 解析值和类型时走了两套声明。

消警告可以用 JSDoc 断言：

```js
const pool = /** @type {import('mysql2/promise').Pool} */ (
  mysql2.createPool({...})
)
```

以运行时为准：

```js
conn.constructor.name // PromisePoolConnection
typeof pool.end()     // object（Promise）
```

### 15.6 今天最后的结论

> **release 是“还位置”，不是“删连接”；end 才是关连接。  
> IDE 的 query 弱警告、void、非 Promise，多数是 mysql2 类型解析问题，先看运行时。**

更新：2026-12-05
