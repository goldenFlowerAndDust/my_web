# Node.js 模块导入导出与 `.mjs` / `.js` 区别

> 总目录与阅读路线：[00-MySQL作业笔记导航.md](00-MySQL作业笔记导航.md)  
> 下一篇：[从第四次作业开始-MySQL连接池知识总览.md](从第四次作业开始-MySQL连接池知识总览.md)

> 读者：我自己  
> 项目：`D:\GitHub\my_web\内容文件夹\node.js\作业\第四次作业`  
> 用途：讲清 `import` / `export`、`require` / `module.exports`，以及为什么这个项目用 `.mjs`。  
> 相关文档：  
> - 连接池：[从第四次作业开始-MySQL连接池知识总览.md](从第四次作业开始-MySQL连接池知识总览.md)  
> - SQL 参数化：[MySQL参数化查询与SQL注入.md](MySQL参数化查询与SQL注入.md)  
> - 问题流水账：[问题记录.md](问题记录.md)

## 读法

- 先看第 1～3 章：Node 怎么判断一个文件是 ESM 还是 CommonJS。
- 再看第 4～5 章：两种模块的导入导出写法。
- 第 6～7 章：为什么这个项目用 `.mjs`，`.js` 能不能用 `import`。
- 第 8～10 章：实用差异、项目代码逐行解释、常见错误。

---

## 1. 一句话结论

> **`.mjs` 不是“解锁 import 的开关”，而是告诉 Node：“这个文件按 ESM 解析”。**

`import` / `export` 属于 **ESM**。  
一个文件能不能用 `import`，取决于 Node 把它当成 ESM 还是 CommonJS，不是取决于你写了 `import` 这三个字母。

这个项目用 `.mjs`，是因为：

```json
// package.json
{
  "dependencies": {
    "mysql2": "^3.26.1"
  }
}
```

没有 `"type": "module"`，所以 `.js` 默认按 CommonJS 处理。  
把文件命名成 `.mjs`，可以逐文件明确使用 ESM，不用改整个项目。

---

## 2. Node 怎么判断模块类型

Node 看两个东西：

1. 文件扩展名；
2. 最近的 `package.json` 里的 `"type"`。

| 文件 | 条件 | Node 当成 |
|---|---|---|
| `.mjs` | 总是 | ESM |
| `.cjs` | 总是 | CommonJS |
| `.js` | 最近的 `package.json` 有 `"type": "module"` | ESM |
| `.js` | 没有 `type`，或 `"type": "commonjs"` | CommonJS |

所以：

```text
.mjs → 一定是 ESM
.cjs → 一定是 CommonJS
.js  → 看 package.json 的 type
```

### 没有 package.json 时

`.js` 默认按 CommonJS 处理。

### `node -e` / stdin

可以用：

```powershell
node --input-type=module -e "import fs from 'node:fs'; console.log(typeof fs.readFileSync)"
```

---

## 3. CommonJS 与 ESM 总对比

| | CommonJS（CJS） | ESM |
|---|---|---|
| 扩展名 | `.cjs`，或默认的 `.js` | `.mjs`，或 `"type": "module"` 的 `.js` |
| 导入 | `require()` | `import` |
| 导出 | `module.exports` / `exports` | `export` |
| 加载方式 | 运行时、同步 | 静态解析 + 异步 |
| 顶层 await | 不支持 | 支持 |
| `__dirname` / `__filename` | 有 | 没有，用 `import.meta` |
| `require` | 有 | 默认没有 |
| 扩展名 | 可省略 | 相对路径必须写扩展名 |
| 严格模式 | 默认不严格 | 默认严格 |
| 顶层 `this` | `module.exports` | `undefined` |
| Tree-shaking | 较难 | 较容易 |

---

## 4. CommonJS 写法

### 4.1 导出

导出一个对象：

```js
// db.js
const mysql = require('mysql2/promise')

const pool = mysql.createPool({...})

module.exports = pool
```

导出多个：

```js
module.exports = {
  pool,
  createPool,
}
```

或：

```js
exports.pool = pool
exports.createPool = createPool
```

注意：

- `exports` 一开始指向 `module.exports`；
- 不要只写 `exports = {...}`，那只是换了局部变量；
- 要整体替换，用 `module.exports = {...}`。

### 4.2 导入

```js
const pool = require('./db.js')
```

解构：

```js
const { pool, createPool } = require('./db.js')
```

### 4.3 特点

- `require` 是同步的；
- 可以放在 `if` 里；
- 路径扩展名可省略；
- 有 `__dirname`、`__filename`；
- 适合老项目、CommonJS 生态。

---

## 5. ESM 写法

### 5.1 默认导出 / 默认导入

导出：

```js
// db.mjs
import mysql from 'mysql2/promise'

const pool = mysql.createPool({...})

export default pool
```

导入：

```js
// app.mjs
import pool from './db.mjs'
```

默认导入的名字随便取：

```js
import pool from './db.mjs'
import DB from './db.mjs'
```

默认导出的名字固定是 `default`，导入时只是起本地别名。

### 5.2 具名导出 / 具名导入

导出：

```js
export const pool = mysql.createPool({...})
export function createPool() {}
```

或：

```js
const pool = ...
function createPool() {}

export { pool, createPool }
```

导入必须对名字：

```js
import { pool, createPool } from './db.mjs'
```

改名用 `as`：

```js
import { pool as DB } from './db.mjs'
```

### 5.3 默认 + 具名共存

```js
export default pool
export { createPool }
```

```js
import pool, { createPool } from './db.mjs'
```

### 5.4 命名空间导入

```js
import * as db from './db.mjs'

console.log(db.default)   // 默认导出
console.log(db.pool)      // 具名导出
```

### 5.5 重新导出

```js
export { pool } from './db.mjs'
export { default } from './db.mjs'
export { default as pool } from './db.mjs'
```

### 5.6 动态 import

静态 `import` 只能写在模块顶层。  
需要条件加载时用：

```js
const { default: pool } = await import('./db.mjs')
```

动态 `import()` 返回模块命名空间对象：

- 默认导出在 `.default`；
- 具名导出在对应属性。

### 5.7 ESM 的特点

- 静态解析：import 在模块执行前处理；
- 支持顶层 await；
- 相对路径必须写扩展名；
- 没有 `require`、`__dirname`、`__filename`；
- 默认严格模式；
- 顶层 `this` 是 `undefined`。

---

## 6. 为什么这个项目用 `.mjs`

### 6.1 项目没有 `"type": "module"`

`package.json`：

```json
{
  "dependencies": {
    "mysql2": "^3.26.1"
  }
}
```

没有 `type`，所以：

```text
.js → CommonJS
.mjs → ESM
```

### 6.2 连接池模块用默认导出

```js
// 题目-模块mysq-练习建立连接池l.mjs
import mysql2 from 'mysql2/promise'
import path from 'node:path'

// ...
const pool = mysql2.createPool({...})

export default pool
```

### 6.3 作业脚本用默认导入

```js
// 真正作业题目.mjs
import pool from './题目-模块mysq-练习建立连接池l.mjs'

const [rows] = await pool.query('SELECT * FROM students')
```

`.mjs` 让 Node 明确按 ESM 解析，所以：

- `import` 合法；
- `export default` 合法；
- 顶层 `await` 合法。

### 6.4 如果改成 `.js`

没有 `"type": "module"` 时，把两个文件改成 `.js`：

```text
题目-模块...js
真正作业题目.js
```

运行会报：

```text
Cannot use import statement outside a module
```

或者：

```text
SyntaxError: Cannot use import statement outside a module
```

因为 Node 把 `.js` 当 CommonJS，CommonJS 不认 `import` 声明。

---

## 7. `.js` 也能用 import 吗

能，但要让 Node 知道它是 ESM。

### 方案 A：给 package.json 加 type

```json
{
  "type": "module",
  "dependencies": {
    "mysql2": "^3.26.1"
  }
}
```

之后：

```text
.js → ESM
.cjs → CommonJS
```

同样的代码可以写成 `.js`：

```js
// db.js
import mysql from 'mysql2/promise'

export default pool
```

```js
// app.js
import pool from './db.js'
```

### 方案 B：保持 `.mjs`

不改 `package.json`，逐文件用 `.mjs`：

```text
db.mjs
app.mjs
```

### 方案 C：用 CommonJS

不写 `import`，改 `require`：

```js
// db.js
const mysql = require('mysql2/promise')
module.exports = pool
```

```js
// app.js
const pool = require('./db')
```

### 怎么选

| 场景 | 建议 |
|---|---|
| 新项目、想用顶层 await | `"type": "module"` + `.js` |
| 单个文件想明确 ESM | `.mjs` |
| 老项目/依赖 CommonJS | `.js` + `require` |
| 混合项目 | ESM 用 `.mjs`，CJS 用 `.cjs` |

关键：

> `.mjs` 不是唯一办法，只是“这个文件一定是 ESM”的显式标记。

### 7.5 mysql 模块的 require/import

CommonJS：

```js
const mysql = require('mysql2')
const mysqlPromise = require('mysql2/promise')
```

ESM：

```js
import mysql from 'mysql2'
import mysqlPromise from 'mysql2/promise'
```

注意：

- `mysql` 是回调版；
- `mysql2/promise` 是 Promise 版；
- `.mjs` 里默认没有 `require`；
- `conn` 只是变量名，和 require/import 无关。

---

## 8. ESM 与 CommonJS 的实用差异

### 8.1 `__dirname`

CommonJS：

```js
console.log(__dirname)
```

ESM 没有，使用：

```js
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
console.log(__dirname)
```

Node 20.11+ 还可以：

```js
console.log(import.meta.dirname)
```

这个项目用的就是：

```js
process.loadEnvFile(path.join(import.meta.dirname, '.env'))
```

### 8.2 `require`

ESM 没有 `require`。  
确实需要时：

```js
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const pkg = require('./package.json')
```

但优先用 `import`。

### 8.3 扩展名

ESM：

```js
import pool from './db.mjs' // 必须写 .mjs
```

不能依赖 CommonJS 的扩展名补全。

### 8.4 顶层 await

ESM 可以：

```js
const [rows] = await pool.query('SELECT * FROM students')
```

CommonJS 不行，只能在 `async` 函数里：

```js
async function main() {
  const [rows] = await pool.query('SELECT * FROM students')
}

main()
```

### 8.5 import 提升

ESM 的 import 是静态提升的：

```js
console.log(x) // 这里已经能访问 import
import { x } from './x.mjs'
```

CommonJS 的 require 按执行顺序来。

### 8.6 严格模式

ESM 默认严格模式：

```js
// 未声明变量直接赋值会报错
x = 1
```

CommonJS 默认不严格，除非加 `'use strict'`。

---

## 9. 这个项目的代码逐行看

### 9.1 连接池模块

```js
import mysql2 from 'mysql2/promise'
```

- ESM 默认导入；
- `mysql2/promise` 的默认导出是 Promise API；
- 不是 `require('mysql2/promise')`。

```js
import path from 'node:path'
```

- Node 内置模块；
- `node:` 前缀更明确。

```js
process.loadEnvFile(path.join(import.meta.dirname, '.env'))
```

- `import.meta.dirname` 是 ESM 的当前目录；
- CommonJS 里会用 `__dirname`。

```js
const pool = mysql2.createPool({...})
export default pool
```

- 默认导出池；
- 导入方名字随便取。

### 9.2 作业脚本

```js
import pool from './题目-模块mysq-练习建立连接池l.mjs'
```

- 默认导入；
- 路径必须带 `.mjs`；
- 导入的是池对象，不是 `{ pool }`。

```js
const [rows] = await pool.query('SELECT * FROM students')
```

- 顶层 await；
- 只有 ESM 能这么写。

---

## 10. 常见错误

### 10.1 `Cannot use import statement outside a module`

原因：

- `.js` 被当 CommonJS；
- 或 `package.json` 没有 `"type": "module"`。

解决：

- 改 `.mjs`；
- 或加 `"type": "module"`；
- 或改用 `require`。

### 10.2 `does not provide an export named 'default'`

原因：对方是具名导出，你用默认导入。

```js
// x.mjs
export { pool }
```

```js
// 错
import pool from './x.mjs'
```

正确：

```js
import { pool } from './x.mjs'
```

或对方加：

```js
export default pool
```

### 10.3 `Export 'connection' is not defined`

原因：变量在块级作用域里。

```js
try {
  const connection = ...
}

export { connection } // 错
```

正确：

```js
let connection

try {
  connection = ...
}

export { connection }
```

或者直接导出池：

```js
const pool = mysql2.createPool({...})
export default pool
```

### 10.4 `require is not defined`

原因：ESM 没有 `require`。

解决：

- 用 `import`；
- 或 `createRequire`；
- 或改用 CommonJS 文件。

### 10.5 `ERR_MODULE_NOT_FOUND`

原因：

- 相对路径没写扩展名；
- 路径大小写不对；
- 文件确实不存在。

ESM 要写：

```js
import pool from './db.mjs'
```

不是：

```js
import pool from './db'
```

### 10.6 默认导入和具名导入混了

```js
// 默认
import pool from './db.mjs'

// 具名
import { pool } from './db.mjs'

// 默认 + 具名
import pool, { createPool } from './db.mjs'
```

---

## 11. 速查表

### CommonJS

```js
const pool = require('./db.js')
module.exports = pool
exports.pool = pool
```

### ESM 默认

```js
import pool from './db.mjs'
export default pool
```

### ESM 具名

```js
import { pool } from './db.mjs'
export { pool }
export { pool as DB }
```

### ESM 默认 + 具名

```js
import pool, { createPool } from './db.mjs'
```

### ESM 命名空间

```js
import * as db from './db.mjs'
```

### 动态导入

```js
const { default: pool } = await import('./db.mjs')
```

### 判断模块类型

```text
.mjs → ESM
.cjs → CommonJS
.js  → 看 package.json 的 type
```

### 加 type

```json
{
  "type": "module"
}
```

---

## 12. 自测题

1. `.mjs` 一定是 ESM 吗？
2. `.cjs` 一定是 CommonJS 吗？
3. 没有 `"type": "module"` 时，`.js` 默认是什么？
4. `import` 出现 `Cannot use import statement outside a module`，怎么修？
5. 默认导出和具名导出的导入写法有什么区别？
6. `export default pool` 导入时名字必须叫 `pool` 吗？
7. 具名导出能用 `as` 改名吗？
8. ESM 里怎么拿当前目录？
9. ESM 里能用 `require` 吗？
10. ESM 相对路径能省略扩展名吗？
11. 顶层 await 哪个模块系统支持？
12. 这个项目为什么用 `.mjs`？

### 答案

1. 是。
2. 是。
3. CommonJS。
4. 改 `.mjs`，或加 `"type": "module"`，或改 `require`。
5. 默认导入名字自由；具名导入必须对名字，可用 `as`。
6. 不需要，名字随便取。
7. 可以：`import { pool as DB }`。
8. `import.meta.dirname` 或 `fileURLToPath(import.meta.url)`。
9. 默认不能，需要 `createRequire`。
10. 不能，必须写扩展名。
11. ESM。
12. 项目没有 `"type": "module"`，`.mjs` 逐文件明确 ESM。

---

## 13. 一句话总结

> `.mjs` 不是 import 的开关，而是“这个文件按 ESM 解析”的标记；`.js` 也能用 import，但要在 `package.json` 里加 `"type": "module"`，否则它默认是 CommonJS。

下一步：[从第四次作业开始-MySQL连接池知识总览.md](从第四次作业开始-MySQL连接池知识总览.md)  
返回：[00-MySQL作业笔记导航.md](00-MySQL作业笔记导航.md)

更新时间：2026-12-08
