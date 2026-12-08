# 从第四次作业开始：MySQL 连接池知识总览

> 总目录与阅读路线：[00-MySQL作业笔记导航.md](00-MySQL作业笔记导航.md)  
> 上一篇：[Node模块导入导出与mjs区别.md](Node模块导入导出与mjs区别.md)  
> 下一篇：[MySQL参数化查询与SQL注入.md](MySQL参数化查询与SQL注入.md)

> 读者：我自己  
> 项目：`D:\GitHub\my_web\内容文件夹\node.js\作业\第四次作业`  
> 用途：从“能跑”到“知道为什么能跑”，把连接池这一条链路串起来。  
> 相关文档：  
> - SQL 注入、`?` / `:name`、`SET ?`、插入结果：[MySQL参数化查询与SQL注入.md](MySQL参数化查询与SQL注入.md)  
> - Node 模块与 `.mjs` / `.js`：[Node模块导入导出与mjs区别.md](Node模块导入导出与mjs区别.md)  
> - 问题流水账：[问题记录.md](问题记录.md)

## 读法

- 第一次读：第 1～5 章，先跑通并理解池。
- 出问题：第 6～8 章，按连接链路排查。
- 复习：第 9～12 章，看踩坑、自测和速查。
- 本文只讲连接池；SQL 怎么写、返回值怎么看，去另一份文档。

---

## 1. 全景：这个项目在做什么

一句话：

> **Node.js 用 mysql2 连接池连上 MySQL，查询 `students` 表并打印结果。**

数据流：

```text
真正作业题目.mjs
  ↓ import
题目-模块mysq-练习建立连接池l.mjs
  ↓ 读取 .env
mysql2.createPool()
  ↓ 第一次使用时才真正建连接
MySQL80（127.0.0.1:3306）
  ↓ 认证
student_app 数据库
  ↓ SQL
students 表
  ↓
rows 返回给 Node
```

三句话分工：

- Node.js：组织代码、发 SQL、处理结果；
- mysql2：管理连接、协议、参数转义；
- MySQL：启动服务、认证、执行 SQL、返回数据。

---

## 2. 项目文件各管什么

```text
第四次作业\
├─ .env
├─ package.json
├─ package-lock.json
├─ node_modules\
├─ 题目-模块mysq-练习建立连接池l.mjs
├─ 真正作业题目.mjs
├─ 问题记录.md
├─ 从第四次作业开始-MySQL连接池知识总览.md
└─ MySQL参数化查询与SQL注入.md
```

| 文件 | 作用 |
|---|---|
| `.env` | 数据库地址、端口、用户、密码、库名 |
| `package.json` | 声明 `mysql2` 依赖 |
| `node_modules/` | 实际安装的包 |
| `题目-...mjs` | 建池，默认导出 |
| `真正作业题目.mjs` | 导入池，执行查询/插入，打印结果 |
| `问题记录.md` | 每个问题的现象、根因、排查过程 |
| 本文 | 连接池知识总览 |
| SQL 文档 | 参数化查询与注入 |

---

## 3. 最小可运行版本

### 3.1 连接池模块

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

关键点：

- `createPool` 是**惰性**的：创建对象时不一定马上连；
- 第一次 `query` / `getConnection` 时才建立连接；
- `allowPublicKeyRetrieval` 是本地开发方便，生产用 TLS/公钥；
- `connectionLimit: 10`，不要写 0（0 表示不限制）。

### 3.2 普通查询：自动借还

```js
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

`pool.query()` 的流程：

```text
借连接 → 执行 SQL → 归还连接
```

不需要手动 `release()`。

### 3.3 需要手动借连接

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

什么时候必须 `getConnection()`：

- 事务；
- 多条语句必须共用一个会话；
- 临时表；
- 依赖连接级状态。

普通查询用 `pool.query()` 就够了。

### 3.4 一次性脚本的完整骨架

```js
import pool from './题目-模块mysq-练习建立连接池l.mjs'

try {
  const conn = await pool.getConnection()

  try {
    const [rows] = await conn.query('SELECT * FROM students')
    console.log(rows)
  } finally {
    conn.release()
  }
} catch (err) {
  console.error(err.message)
} finally {
  await pool.end()
}
```

顺序：

```text
建池 → 借连接 → 执行 → release → pool.end()
```

---

## 4. 前置基础：Node.js / ESM / async

### 4.1 模块系统：详见另一篇

这个项目是 ESM：

```js
import mysql2 from 'mysql2/promise'
export default pool
```

- `.mjs` 一定按 ESM；
- `.js` 默认 CommonJS；
- `"type": "module"` 可让 `.js` 按 ESM。

CommonJS / ESM 的完整对比、`require`、`module.exports`、`.cjs`、顶层 await、`__dirname`：

> 看 [Node模块导入导出与mjs区别.md](Node模块导入导出与mjs区别.md)。

这里只记住本项目用法：

```js
import pool from './题目-模块mysq-练习建立连接池l.mjs'
```

### 4.2 import / export 速览

默认导出：

```js
export default pool
```

默认导入名字随便取：

```js
import pool from './x.mjs'
import DB from './x.mjs'
```

具名导出/导入必须对名字：

```js
export { pool }
import { pool } from './x.mjs'
```

默认和具名可以共存：

```js
export default pool
export { createPool }
```

```js
import pool, { createPool } from './x.mjs'
```

详细语法、别名、命名空间、重导出见 Node 模块文档第 5 章。

### 4.3 Promise / async / await

```js
const [rows] = await pool.query('SELECT ...')
```

- `pool.query()` 返回 Promise；
- `await` 等它完成；
- 拿到 `[rows, fields]`。

`await` 不是 Promise，它是**等待 Promise/thenable 的语法**：

```js
const p = pool.query('SELECT ...') // Promise
const [rows] = await p             // 等这个 Promise
```

- Promise 是对象/状态；
- `await` 是消费它的写法；
- `await` 可以等任何 thenable；
- `await 1` 也能过，但立即完成，没意义。

`async` 函数一定返回 Promise：

```js
async function f() {
  return 1
}

f() // Promise<1>
```

#### await 不会把回调版变成 Promise

```js
// mysql2 回调版
connection.query('SELECT ...', (err, rows) => {})
```

这里 `query()` 返回的是 Query 对象，不是 Promise API。  
`await` 它不保证等回调完成。

要用 await，选：

```js
import mysql2 from 'mysql2/promise'
```

或者自己 `promisify`。

#### await 不等于“整个文件同步”

`await` 只暂停**当前 async 函数**，不会阻塞事件循环：

```js
console.log('A')

const [rows] = await pool.query('SELECT ...')

console.log('B')
```

等待期间，Node 还能处理别的请求/定时器。

- 用了 await 的代码“看起来像同步”，本质还是异步；
- 不是整个文件都要 await；
- 只有需要等结果的 async 函数才 await；
- 没有 await 的普通函数不需要 `async`。

同一个文件里同步和异步混用很正常：

```js
function formatStudent(row) {
  return `${row.students_id} - ${row.name}`
}

async function getStudents() {
  const [rows] = await pool.query('SELECT * FROM students')
  return rows.map(formatStudent)
}
```

`formatStudent` 是同步函数，`getStudents` 是异步函数，放在一起没问题。

真正要避免的是：

- 在服务端热路径用 `readFileSync` 这类同步阻塞 I/O；
- 同一段流程里混用回调和 Promise 两套 API；
- 该 await 的地方不 await，产生浮动 Promise。

按职责拆文件，不要按“同步/异步”拆文件。

### 4.4 try / catch / finally

```js
try {
  // 可能出错
} catch (err) {
  // 接住错误
} finally {
  // 成功失败都执行
}
```

`finally` 的时机：

- 离开 `try` / `catch` 时执行；
- 等的是 `await`，不是所有异步任务；
- `return` / `throw` 也会触发；
- `process.exit()` 不保证触发。

连接释放必须放 `finally`：

```js
const conn = await pool.getConnection()

try {
  // ...
} finally {
  conn.release()
}
```

### 4.5 作用域

```js
try {
  const connection = ...
}

export { connection } // 错：connection 只在 try 块里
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

#### 内层块可以重名（遮蔽）

同一个作用域不能重复声明：

```js
const rows = [...]
const rows = [...] // 错
```

但内层函数/块可以重新声明，外层的会被“遮住”：

```js
const rows = [{ id: 1 }]

function select() {
  const [rows] = await conn.query('SELECT * FROM students')

  console.log(rows)       // 这里的 rows 是函数内的
  console.log(rows[0])
}
```

`try`、`if`、`for`、函数体都是块级作用域，所以：

```js
{
  const rows = ...
}
```

不会和外层冲突。

好处：

- 不需要为了“重名”不断换英文；
- 局部变量可以叫 `rows`、`result`、`row`，语义更直接。

坏处：

- 容易遮蔽外层变量，改名后忘了里面用的是谁；
- 调试时看不出引用的是内层还是外层。

建议：

- 内层变量尽量语义化：`rows` 复数、`row` 单行；
- 不要为了省名字而随便遮蔽；
- 遮蔽后，打印一下确认拿到的是哪一层。

当前作业里的 `select()` 就有一个小问题：

```js
async function select() {
  const [row] = await conn.query('SELECT * FROM students')

  console.log('查询全部行\n', rows, '\n共' + row.length, '条数据')
  console.log('查询单行-目前第一行\n', rows[0])
}
```

- `row` 是函数内新查的数组；
- `rows` 是外层之前的查询结果；
- 计数用 `row.length`，内容却打印外层 `rows`，混了。

正确：

```js
async function select() {
  const [rows] = await conn.query('SELECT * FROM students')

  console.log('查询全部行\n', rows, '\n共' + rows.length, '条数据')
  console.log('查询单行-目前第一行\n', rows[0])
}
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

## 5. mysql2 连接池

### 5.1 回调 API 与 Promise API

| | `mysql2` | `mysql2/promise` |
|---|---|---|
| 风格 | 回调 | Promise / async-await |
| 导入 | `require('mysql2')` | `import mysql2 from 'mysql2/promise'` |
| 查询 | `query(sql, cb)` | `await query(sql)` |
| 本项目 | 不用 | 用这个 |

> WebStorm 有时会把 `mysql2/promise` 的类型认成回调版，显示 `void`；运行时仍是 Promise。见第 9 章。

### 5.2 createConnection 与 createPool

| | `createConnection` | `createPool` |
|---|---|---|
| 本质 | 一根连接 | 连接池管理器 |
| 连接时机 | 调用时立即连 | 第一次 `query` / `getConnection` 才连 |
| 数量 | 1 | 最多 `connectionLimit` |
| 并发 | 排队 | 多连接并行 |
| 释放 | `conn.end()` | `conn.release()` / `pool.end()` |
| 适合 | 脚本、单连接 | Web 服务、并发 |

常见混淆：

| 题目问法 | 答案 |
|---|---|
| 创建数据库连接的方法 | `createConnection` |
| 创建连接池的方法 | `createPool` |
| 从池里获取连接 | `pool.getConnection` |
| 池上直接执行查询 | `pool.query` |

所以：

- `createConnection` 是**单连接**，也能直接 `query`，但不是池；
- `createPool` 是**池**，连接是惰性建立的；
- 不要因为“项目用池”就把“创建数据库连接”答成 `createPool`。

单连接的正确写法：

```js
const conn = await mysql2.createConnection({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD ?? '',
  database: 'student_app',
})

try {
  const [rows] = await conn.query('SELECT * FROM students')
  console.log(rows)
} finally {
  await conn.end()
}
```

注意：

- `mysql2/promise` 的 `createConnection` 返回 Promise，必须 `await`；
- 是 `port`，不是 `post`；
- `host` 不能写 `location`，要写 IP/域名；
- 单连接用 `conn.end()`，不是 `release()`；
- 单连接没有 `getConnection()`；`getConnection` 是池的方法；
- 单连接直接 `conn.query()`；
- 如果只是测试另一个库，可以把 `database` 换成目标库；同账号仍需有权限且库存在。

```js
const otherConn = await mysql2.createConnection({...})

try {
  const [rows] = await otherConn.query('SELECT * FROM students')
  console.log(rows)
} finally {
  await otherConn.end()
}
```

`createConnection` 返回的是 `Connection`，不是 `Pool`。  
变量名不要叫 `newPool`，容易误以为它有 `getConnection()`。

#### connect() 不是必须的

`query()` 会自动建立连接：

```js
const connection = mysql.createConnection({...})

connection.query('SELECT * FROM students', (err, results) => {
  if (err) throw err
  console.log(results)
})
```

没有显式 `connect()`，也能执行 SQL。

显式 `connect()` 的用途：

```js
connection.connect((err) => {
  if (err) throw err
  console.log('连接成功')
})
```

- 提前验证 host/账号/密码；
- 启动时尽早发现连接错误；
- 不是执行 SQL 的前置条件。

Promise 版 `await createConnection()` 已经等到连接建立，不需要再 `connect()`。

所以：

> “必须调用 connect 才能执行 SQL”是错的；query 会隐式连接，connect 是可选的提前验证。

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

区别：

- `pool.query()`：借、执行、还，一步完成；
- `getConnection()`：手动借，必须手动 `release()`。

#### 一根连接不能真正并发查询

MySQL 协议在一条连接上是**串行**的：

```text
query A → 等 A 结果 → query B → 等 B 结果
```

即使代码里连续写：

```js
conn.query('SELECT ...')
conn.query('SELECT ...')
```

mysql2 也会把它们排进同一根连接的队列，前一条完成后再发下一条。

所以：

- 一根连接不能同时并发执行多条 query；
- 同一个连接上，结果通常按发出顺序回来；
- 不要依赖“回调顺序”当同步保证，重要流程用 `await`；
- 池可以并发，是因为池里有多根连接；
- 不同连接之间没有顺序保证。

Promise 版不是“同步”：

```js
console.log('A')
const p = conn.query('SELECT ...')
console.log('B')
const [rows] = await p
console.log('C')
```

输出是 `A → B → C`；`await` 只是暂停当前 async 函数，底层 I/O 还是异步的。

### 5.4 release 与 end

| 方法 | 作用 |
|---|---|
| `conn.release()` | 把借出的连接还给池 |
| `pool.end()` | 关闭整个池 |
| `conn.end()` | 关闭一根独立连接 |

`release()` 不是“关闭连接”，而是：

> **把连接的使用权还给池，让这个位置可以再次借给别人。**

所以：

- 连接不关闭；
- socket 还开着；
- 内存不立即释放；
- `SHOW PROCESSLIST` 里还能看到连接，正常。

`pool.end()` 才是关闭池里所有连接：

- Promise 版必须 `await`；
- 关闭后池不能再用；
- 后续查询报 `Pool is closed`。

回调版有 callback：

```js
pool.end((err) => {
  if (err) throw err
  console.log('池已关闭')
})
```

Promise 版没有 callback：

```js
await pool.end()
```

不要给 Promise 版的 `pool.end()` 传 callback，写 `await` 就行。

顺序：

```js
const conn = await pool.getConnection()

try {
  // ...
} finally {
  conn.release()
}

await pool.end()
```

先还，再关。

#### 单连接 conn.end()

回调版：

```js
connection.end((err) => {
  if (err) throw err
  console.log('连接已关闭')
})
```

Promise 版：

```js
await connection.end()
```

说明：

- `end()` 是优雅关闭，会等已排队的查询处理完；
- `destroy()` 是立即断开，不等队列；
- 回调版 `end(cb)` 的 `err` 成功时通常是 `null`；
- Promise 版没有 callback，用 `await`/`catch`；
- 从池里借出的 `conn` 不要 `end()`，要 `release()`。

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

`pool.query()` 每次可能换连接，不能保证事务在同一个会话里。

### 5.6 连接池配置

| 配置 | 含义 | 常见值 |
|---|---|---|
| `connectionLimit` | 最多同时几根连接 | 10 |
| `waitForConnections` | 池满是否排队 | true |
| `queueLimit` | 最多排多少个 | 0（不限）/ 50 |
| `allowPublicKeyRetrieval` | 是否允许取 RSA 公钥 | 本地 true |
| `dateStrings` | 日期按字符串返回 | true |

注意：

- `connectionLimit: 0` 在 mysql2 里表示**不限制连接数**，不是 0 根；
- `queueLimit: 0` 表示等待队列不限制长度；
- `allowPublicKeyRetrieval: true` 只建议本地/可信内网。

### 5.7 设计原则

1. 一个项目只建一个池，不要每个请求 `createPool`。
2. 普通查询用 `pool.query`，需要事务/会话才 `getConnection`。
3. 借了连接必须 `release`，放在 `finally`。
4. 池只在最外层 `end`，不要每个查询 `end`。
5. 配置进 `.env`，不写死密码。
6. 错误分层：连接错误、认证错误、SQL 错误分开看。
7. 命名准确：`pool` 是池，`conn` 是连接，`DB` 太模糊。
8. 先 `SELECT 1` 验证连接，再查业务表。
9. IDE 类型提示不等于运行时，以实际执行结果为准。
10. 学习记录和问题记录分开。

### 5.8 多数据库怎么组织

技术上，一个模块可以导出多个连接/池；但两个数据库塞一个文件，通常不是好组织方式。

#### 同一台 MySQL、同一个账号

优先考虑**一个池 + 全限定表名**：

```sql
SELECT * FROM student_app.students;
SELECT * FROM new_student_app.students;
```

这样不需要第二个池。  
`database` 只决定默认库；全限定名可以跨库。

#### 不同数据库/不同账号/不同主机

分开建池：

```text
db/
├─ index.mjs          // 统一导出
├─ studentPool.mjs    // student_app
└─ otherPool.mjs      // new_student_app
```

```js
// db/studentPool.mjs
import mysql2 from 'mysql2/promise'

export default mysql2.createPool({
  database: 'student_app',
  // ...
})
```

```js
// db/otherPool.mjs
import mysql2 from 'mysql2/promise'

export default mysql2.createPool({
  database: 'new_student_app',
  // ...
})
```

```js
// db/index.mjs
export { default as studentPool } from './studentPool.mjs'
export { default as otherPool } from './otherPool.mjs'
```

#### 不要靠 USE 切库

```js
pool.query('USE new_student_app')
```

池里下一次查询可能换一根连接，不能保证还在这个库。

#### 单连接 vs 池

- 只是临时看另一个库：`createConnection` + `query` + `end`；
- 长期用另一个库：单独 `createPool`；
- 同一台服务器、同一个账号：一个池 + 全限定名最省。

### 5.9 监听连接成功与池事件

#### 池：connection 事件

```js
const pool = mysql2.createPool({...})

pool.on('connection', (conn) => {
  console.log('MySQL 新连接已建立', conn.threadId)
})
```

`connection` 事件在**池新建一根物理连接**时触发。

Promise 版也有这些事件：

```js
import mysql2 from 'mysql2/promise'

const pool = mysql2.createPool({...})

pool.on('connection', (conn) => {
  console.log('Promise 池新连接', conn.threadId)
})
```

Promise 只改变查询结果的写法，不会把池变成“没有事件”的对象。

注意：

- 池是惰性的，第一次 `query` / `getConnection` 才建连接；
- 事件要在第一次查询前注册；
- 已有连接被复用，不会再触发 `connection`；
- 每次查询都触发的是 `acquire`，不是 `connection`。

#### 事件名、订阅方法、连接状态

`on` 是订阅方法，不是事件名：

```js
pool.on('connection', cb)
//   ↑       ↑
//  方法    事件名
```

单连接：

```js
connection.on('connect', () => {
  console.log('连接成功')
})

// 更常用的显式等待
connection.connect((err) => {
  if (err) throw err
  console.log('连接成功')
})
```

“是否连接”不是事件，是状态。  
事件只在发生时通知一次；要确认当前能不能用：

```js
await pool.query('SELECT 1 AS ok')
```

或者：

```js
const conn = await pool.getConnection()
try {
  await conn.query('SELECT 1')
} finally {
  conn.release()
}
```

所以：

| 概念 | 是什么 |
|---|---|
| `'connect'` | 单连接事件名 |
| `'connection'` | 池新建连接的事件名 |
| `.on(event, cb)` | 订阅事件的方法 |
| `connect(cb)` | 单连接等待成功的方法 |
| `SELECT 1` | 验证当前连接可用 |

#### 池的其他事件

```js
pool.on('acquire', (conn) => {
  console.log('借出连接', conn.threadId)
})

pool.on('release', (conn) => {
  console.log('归还连接', conn.threadId)
})

pool.on('enqueue', () => {
  console.log('池满，请求排队')
})
```

| 事件 | 触发时机 |
|---|---|
| `connection` | 新建一根物理连接 |
| `acquire` | 从池里借出一根连接 |
| `release` | 连接归还到池 |
| `enqueue` | 池满，请求进入等待队列 |

#### 最可靠的“连接成功”验证

事件是观察，不是保证。  
真正要确认能用：

```js
const [rows] = await pool.query('SELECT 1 AS ok')
console.log(rows)
```

或者：

```js
const conn = await pool.getConnection()
try {
  await conn.query('SELECT 1')
} finally {
  conn.release()
}
```

#### 单连接：createConnection

Promise 版：

```js
const conn = await mysql2.createConnection({...})
console.log('连接成功', conn.threadId)
```

`await` 成功，就表示连接建立成功。

回调版：

```js
const conn = mysql2.createConnection({...})

conn.connect((err) => {
  if (err) throw err
  console.log('连接成功', conn.threadId)
})
```

单连接没有池的 `connection` 事件用法；用 `connect` 回调或 await 结果。

Promise 单连接也不需要监听 `connect` 事件：

- `await createConnection()` 成功，就是连接成功；
- 失败会抛错，用 `try/catch`；
- 之后可以监听 `error`/`end`，但连接成功本身不需要事件。

#### 事件放模块里，还是拆成 API

推荐：**池和事件放同一个模块，直接导池。**

```js
// pool.mjs
import mysql2 from 'mysql2/promise'

const pool = mysql2.createPool({...})

pool.on('connection', (conn) => {
  console.log('新连接', conn.threadId)
})

pool.on('acquire', (conn) => {
  console.log('借出', conn.threadId)
})

pool.on('release', (conn) => {
  console.log('归还', conn.threadId)
})

pool.on('enqueue', () => {
  console.log('池满排队')
})

export default pool
```

使用：

```js
import pool from './pool.mjs'

const conn = await pool.getConnection()
```

这样：

- 不需要函数返回池；
- 不需要参数 `user`；
- 不需要 `await pool.on(...)`；
- 导入方拿到的是池，不是函数。

这是“模块级副作用”，类似 Python 的模块顶层代码：

- 第一次 `import` 时执行一次；
- 再 import 会走缓存，不会重复建池/重复监听；
- `pool` 是模块作用域变量，不是全局变量；
- 监听器挂在池对象上，不污染 `globalThis`。

池是惰性的，`createPool` 本身不会马上连数据库；真正的连接要等第一次 `query` / `getConnection`。

如果不想让 import 有任何副作用，用工厂：

```js
export function createPool(options) {
  const pool = mysql2.createPool(options)
  // attach...
  return pool
}
```

调用方自己决定什么时候创建。

如果要创建多个池，用工厂：

```js
function createPool(options) {
  const pool = mysql2.createPool(options)

  pool.on('connection', (conn) => {
    console.log('新连接', conn.threadId)
  })

  return pool
}

export default createPool
```

使用：

```js
const pool = createPool({ database: 'student_app' })
```

如果想把日志拆成独立 API：

```js
// poolEvents.mjs
export function attachPoolEvents(pool) {
  pool.on('connection', ...)
  pool.on('acquire', ...)
  pool.on('release', ...)
  pool.on('enqueue', ...)
}
```

```js
// main.mjs
import pool from './pool.mjs'
import { attachPoolEvents } from './poolEvents.mjs'

attachPoolEvents(pool)
```

三种方式：

| 方式 | 适合 | 注意 |
|---|---|---|
| 池 + 事件同模块 | 单池应用 | 最简单，推荐 |
| 工厂函数 | 多池/测试 | 返回池，不要返回 Promise |
| 独立事件 API | 复用日志 | 调用方不能忘记 attach |

命名：

```text
pool       连接池
conn       借出来的连接
otherConn  createConnection 的单连接
createPool 工厂函数
options    配置
```

不要：

```text
connection 既当池又当连接
user       当池参数
newPool    当单连接
```

---

## 6. MySQL 连接链路与错误

### 6.1 按顺序排查

```text
1. 服务是否启动：MySQL80
2. 端口是否监听：127.0.0.1:3306
3. 账号密码是否正确
4. 认证插件是否允许
5. 数据库是否存在
6. 表是否存在
7. SQL 是否正确
```

不要一上来就怀疑代码。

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

本地解决：

```js
allowPublicKeyRetrieval: true
```

生产用 TLS 或 `serverPublicKey`。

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
| `Can't add new command when connection is in closed state` | 连接已关闭还继续用 | 先 release，不要提前 end |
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
- `process.loadEnvFile`：Node 20.12+；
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

## 9. 本项目踩坑与 IDE 误报

### 9.1 踩坑速查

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

### 9.2 WebStorm 类型误判的根因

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

### 9.3 哪些是 IDE 误报

| IDE 提示 | 真实情况 |
|---|---|
| `getConnection(): void` | 运行时返回连接对象 |
| `Pool.end(): void` / 非 Promise | 运行时返回 Promise，可 await |
| `未解析的函数或方法 query()` | `PoolConnection.query` 来自 `QueryableBase` mixin |
| `未解析的函数或方法 execute()` | `PoolConnection.execute` 来自 `ExecutableBase` mixin |
| `SET ?` 的 SQL 语法红叉 | WebStorm 把 `SET ?` 当标准 SQL，不认 mysql2 对象展开 |

处理：

```js
// noinspection JSUnresolvedFunction
const [rows] = await conn.query('SELECT ...')
```

或者普通查询直接用池：

```js
const [rows] = await pool.query('SELECT ...')
```

---

## 10. 自测题

先自己回答，再看答案。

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

## 11. 速查卡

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

## 12. 下一步

- 用 Express 包一层 REST API；
- 参数化查询 `?` 防 SQL 注入（见另一份文档）；
- 事务实战：转账/批量插入；
- 启动时校验必需环境变量；
- 优雅退出：`SIGINT` 时先关 HTTP，再 `pool.end()`；
- 测试：用测试库和独立配置；
- 部署：TLS、密钥管理、连接数规划。

---

## 13. 一句话总结

> **Node 用 ESM 组织代码，用 async/await 控制流程；mysql2 用 createPool 管理连接，用 pool.query 自动借还；MySQL 要先启动服务、通过认证、找对库和表；池在最外层 end，连接用完 release。**

下一步：[MySQL参数化查询与SQL注入.md](MySQL参数化查询与SQL注入.md)  
返回：[00-MySQL作业笔记导航.md](00-MySQL作业笔记导航.md)

更新时间：2026-12-08
