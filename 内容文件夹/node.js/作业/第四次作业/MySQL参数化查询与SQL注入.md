# MySQL 参数化查询与 SQL 注入

> 总目录与阅读路线：[00-MySQL作业笔记导航.md](00-MySQL作业笔记导航.md)  
> 上一篇：[从第四次作业开始-MySQL连接池知识总览.md](从第四次作业开始-MySQL连接池知识总览.md)  
> 返回目录：[00-MySQL作业笔记导航.md](00-MySQL作业笔记导航.md)

> 读者：我自己  
> 项目：`D:\GitHub\my_web\内容文件夹\node.js\作业\第四次作业`  
> 用途：讲清“值怎么安全地放进 SQL”，以及插入/更新/删除后到底返回什么。  
> 相关文档：  
> - 连接池、release/end、ESM/async：[从第四次作业开始-MySQL连接池知识总览.md](从第四次作业开始-MySQL连接池知识总览.md)  
> - Node 模块与 `.mjs` / `.js`：[Node模块导入导出与mjs区别.md](Node模块导入导出与mjs区别.md)  
> - 问题流水账：[问题记录.md](问题记录.md)

## 读法

- 第 1～3 章：先知道什么是注入，以及最常用的 `?` + 数组。
- 第 4～5 章：` :name` 和 `SET ?` 两种对象写法。
- 第 6～8 章：插入、批量插入、插入后怎么查回来。
- 第 9～10 章：UPDATE/DELETE 返回什么，输出与 IDE 问题。
- 第 11～13 章：常见错误、自测、速查。

---

## 1. 先记结论

> **值用占位符交给驱动，SQL 结构自己写死；不要用字符串拼值。**

三种安全写法：

| 写法 | 值 | 位置 | 常用方法 |
|---|---|---|---|
| `?` 位置占位 | 数组 | `VALUES (?, ?)`、`WHERE id = ?` | `query` / `execute` |
| `:name` 命名占位 | 对象 | `VALUES (:name)`、`WHERE name = :name` | `query` / `execute`（要开 `namedPlaceholders`） |
| `SET ?` 对象展开 | 对象 | `INSERT ... SET ?`、`UPDATE ... SET ?` | 通常 `query` |

一句话区别：

```text
?      → 一个值一个坑，按数组顺序填
:name  → 一个名字一个坑，按键名填
SET ?  → 对象展开成“列 = 值, 列 = 值”
```

### 1.1 占位符的好处

1. 防 SQL 注入：值只当数据，不当 SQL 结构。
2. 不用手动处理引号：`O'Brien`、`"张三"` 都不会把 SQL 拼断。
3. 不用手动转义：单引号、反斜杠、换行交给驱动。
4. 类型处理更稳：数字、字符串、`null`、日期按类型绑定。
5. 可读性好：SQL 模板固定，值在数组/对象里。
6. 可复用/可预处理：`execute` 可以复用 prepared statement。
7. 减少语法错误：不会因为少一个引号、多一个逗号拼坏 SQL。

但它不是万能的：

- 表名、字段名不能用 `?`，要白名单；
- 仍要做类型/长度校验；
- 数据库账号仍要最小权限。

---

## 2. 什么是 SQL 注入

SQL 注入就是：**用户输入被当成了 SQL 语句的一部分执行。**

### 2.1 危险写法：插入

```js
const name = "张三'); DROP TABLE students; --"

const sql = `INSERT INTO students (name) VALUES ('${name}')`
```

拼出来的 SQL：

```sql
INSERT INTO students (name) VALUES ('张三'); DROP TABLE students; --')
```

本来只想插入一个名字，结果：

1. 先插入；
2. 再执行 `DROP TABLE students`；
3. `--` 把后面的 SQL 注释掉。

### 2.2 危险写法：登录

```js
const sql = `
  SELECT * FROM users
  WHERE username = '${username}' AND password = '${password}'
`
```

如果输入：

```text
username = admin' --
password = 任意
```

SQL 变成：

```sql
SELECT * FROM users
WHERE username = 'admin' --' AND password = '...'
```

密码条件被注释掉，可能直接登录成功。

---

## 3. 安全写法一：`?` + 数组

### 3.1 基本写法

```js
const sql = `
  INSERT INTO students (students_id, name, gender, age, class_name)
  VALUES (?, ?, ?, ?, ?)
`

const values = ['2027018', '张三', '男', 20, '软件三班']

const [result] = await pool.execute(sql, values)
```

顺序对应：

```text
第 1 个 ? ← students_id
第 2 个 ? ← name
第 3 个 ? ← gender
第 4 个 ? ← age
第 5 个 ? ← class_name
```

规则：

- 数组顺序不能错；
- `?` 不要加引号；
- 不要写成 `'?'`；
- 占位符数量要和值数量一致。

### 3.2 为什么能防注入

驱动会把数组里的值当成**数据**：

- 引号会被转义；
- 分号不会变成语句分隔符；
- `--` 不会变成注释；
- 整个值只占一个参数位置。

SQL 结构由你写的模板决定，用户输入只填值。

### 3.3 execute 与 query

| | `query()` | `execute()` |
|---|---|---|
| 处理方式 | 客户端格式化/转义 | 服务端预处理 |
| 位置参数 | 数组最稳，单值有时能兼容 | 必须是数组 |
| 命名参数 | 开 `namedPlaceholders` 后用对象 | 开 `namedPlaceholders` 后用对象 |
| 批量 `VALUES ?` | 可展开二维数组 | 不展开 |
| 适合 | 普通查询、批量插入 | 重复执行、预处理 |

`execute` 位置参数必须数组：

```js
await pool.execute('SELECT ? AS v', ['abc']) // 对
```

```js
await pool.execute('SELECT ? AS v', 'abc') // 错
```

报：

```text
Bind parameters must be array if namedPlaceholders parameter is not enabled
```

`query` 单值有时能自动包成数组，但统一用数组最稳：

```js
await pool.query(
  'INSERT INTO students (name, age) VALUES (?, ?)',
  [name, age]
)
```

### 3.4 引号与标识符

#### 字符串值用单引号

```sql
INSERT INTO students (name) VALUES ('张三')
```

双引号在 MySQL 默认模式下可能也能当字符串，但启用 `ANSI_QUOTES` 后，双引号表示**标识符**：

```sql
INSERT INTO students (name) VALUES ("张三")
-- 可能被理解成：列名为 张三 的列
```

报错：

```text
Unknown column '张三' in 'field list'
```

所以字符串字面量用单引号；更推荐参数化，直接不给引号歧义机会。

#### JS 外层引号与 SQL 内层引号

```js
const sql = "INSERT INTO students (name) VALUES ('张三')"
```

- JS 外层：`"..."`；
- SQL 值：`'张三'`；
- 不需要在 JS 里转义单引号。

但更推荐：

```js
await conn.query(
  'INSERT INTO students (students_id, name, gender, age, class_name) VALUES (?, ?, ?, ?, ?)',
  ['2027018', '疯子', '男', 50, '数控三班']
)
```

#### 字段名不要用单引号

- 字段值（字符串）用单引号；
- 字段名/表名（标识符）用反引号或裸写；
- 单引号包字段名会变成字符串，不是列名。

正确：

```sql
SELECT `name`, `age` FROM `students`
```

或：

```sql
SELECT name, age FROM students
```

错误：

```sql
SELECT 'name', 'age' FROM students
```

这会返回两个字符串，不是列。

#### 引号速查

| 内容 | 写法 | 例子 |
|---|---|---|
| JS 外层字符串 | 单/双/反引号都行 | `"SELECT ..."` |
| SQL 字符串值 | 单引号 | `'张三'` |
| SQL 字段名/表名 | 反引号或裸写 | `` `name` ``、`name` |
| 参数占位符 | `?` / `:name` | `VALUES (?)` |
| 占位符的值 | 数组/对象 | `['张三']` |

> 最稳：JS 外层用双引号包 SQL，SQL 值用 `?` 占位，字段名用反引号或裸写。

### 3.5 表名、字段名不能直接用 `?`

```js
// 不行
pool.execute('INSERT INTO ? (name) VALUES (?)', [table, name])
```

原因：`?` 是**值**占位符，不是标识符占位符。

表名/字段名要：

- 写死；
- 或白名单校验：

```js
const allowedTables = new Set(['students', 'classes'])
if (!allowedTables.has(table)) {
  throw new Error('非法表名')
}
```

mysql2 的 `??` 是标识符占位符，但也不建议直接拼接用户输入。

### 3.6 mysql2 没有 queryOne()

`mysql2` / `mysql2/promise` 没有 `queryOne()` 方法。

查询接口是：

```js
const [rows, fields] = await conn.query(sql, params)
```

即使只查一行，`rows` 仍然是**数组**：

```js
const [rows] = await conn.query(
  'SELECT * FROM students WHERE id = ? LIMIT 1',
  [id]
)

const student = rows[0] ?? null
```

`execute` 也一样：

```js
const [rows] = await conn.execute(
  'SELECT * FROM students WHERE id = ? LIMIT 1',
  [id]
)
```

可以自己封装：

```js
async function queryOne(conn, sql, params) {
  const [rows] = await conn.query(sql, params)
  return rows[0] ?? null
}
```

```js
const student = await queryOne(
  conn,
  'SELECT * FROM students WHERE id = ? LIMIT 1',
  [id]
)
```

注意：

- `queryOne` 不是 mysql2 的 API；
- 某些 ORM/查询构造器有类似名字：`findOne`、`first`、`getOne`；
- 原生 mysql2 只有 `query` / `execute`，返回行数组；
- 单行查询加 `LIMIT 1`，不要依赖“只返回一行”。

### 3.7 查询返回几行

`rows` 是数组，所以直接：

```js
const [rows] = await conn.query(
  'SELECT * FROM students WHERE age = ?',
  [20]
)

console.log(rows.length) // 返回了几行
```

**SELECT 的 `rows` 永远是数组**，不是单个对象：

```js
console.log(rows)
```

0 行：

```js
[]
```

1 行：

```js
[
  { id: 5, name: '张三', age: 20, ... }
]
```

多行：

```js
[
  { id: 5, name: '张三', ... },
  { id: 6, name: '李四', ... },
]
```

所以：

```js
const row = rows[0] // 第一行是对象
```

为什么 `typeof rows` 是 `'object'`，不是 `'array'`？

因为 JS 的 `typeof` 不区分数组：

```js
typeof []        // 'object'
typeof {}        // 'object'
typeof null      // 'object'
```

数组本身也是对象。

判断是不是数组用：

```js
Array.isArray(rows) // true
```

其他方式：

```js
rows instanceof Array
Object.prototype.toString.call(rows) // '[object Array]'
rows.constructor.name               // 'Array'
```

注意：

- `typeof rows === 'object'` 不代表它不是数组；
- `Array.isArray(rows)` 才是可靠判断；
- `rows.length` 和 `rows[0]` 能正常用，就说明它是数组；
- `typeof null === 'object'`，所以不要只靠 `typeof` 判断对象/数组。

注意：

- `rows` 永远是数组（SELECT）；
- `rows[0]` 才是行对象；
- 0 行时 `rows[0]` 是 `undefined`；
- INSERT/UPDATE/DELETE 的第一个元素才是 `ResultSetHeader` 对象；
- 某些 ORM 的 `findOne`/`queryOne` 可能返回对象，那不是 mysql2 原生行为。

要点：

- `rows.length` 是 **SELECT 返回的行数**；
- mysql2 没有单独的 `rowCount` 属性；
- `fields.length` 是列数，不是行数；
- INSERT/UPDATE/DELETE 用 `affectedRows`，不是 `rows.length`；
- `LIMIT` 会影响 `rows.length`，它是“本次返回几行”，不是“表里总共几行”。

想查总行数，用 `COUNT(*)`：

```js
const [result] = await conn.query(
  'SELECT COUNT(*) AS total FROM students WHERE age = ?',
  [20]
)

console.log(result[0].total)
```

注意：

- `COUNT(*)` 返回的是一行结果，`result.length` 是 1；
- 真正的数量在 `result[0].total`；
- 大数据量时，不要为了计数把所有行查出来；
- `COUNT(*)` 的结果类型可能是数字/字符串，必要时 `Number(...)`。

### 3.8 查询结果在哪个参数

#### query 第二个参数是什么

看有没有占位符：

```js
// 没有占位符：第二个参数是 callback
connection.query('SELECT * FROM students', (err, results, fields) => {})

// 有占位符：第二个参数是 values，callback 是第三个
connection.query(
  'SELECT * FROM students WHERE id = ?',
  [5],
  (err, results, fields) => {}
)
```

所以“第二个参数通常是 callback”只在**没有 values** 时成立。  
有参数时，第二个参数是值，第三个才是 callback。

Promise 版没有 callback：

```js
const [rows, fields] = await conn.query(
  'SELECT * FROM students WHERE id = ?',
  [5]
)
```

第二个参数是 `values`，结果通过 `await` 返回。

#### 回调版

```js
connection.query(
  'SELECT * FROM students',
  (err, results, fields) => {
    if (err) throw err
    console.log(results) // 查询结果
    console.log(fields)  // 列信息
  }
)
```

注意：SQL 不是回调的第一个参数。

- `query(sql, ..., callback)` 的 SQL 是 **query 方法的参数**；
- `callback(err, results, fields)` 的第一个参数是 `err`。

这是 Node 的 error-first callback 风格：

```js
(err, results, fields)
 1     2        3
```

`err` 为 `null` 表示成功，不为 `null` 表示出错。  
不要写成 `if (err === null)` 才处理成功，统一用：

```js
if (err) {
  // 出错
  return
}
```

参数顺序：

```text
(err, results, fields)
 1     2        3
```

查询结果在**第二个参数** `results`。

#### Promise 版

没有回调，`await query()` 返回一个数组：

```js
const [rows, fields] = await conn.query('SELECT * FROM students')

console.log(rows)   // 查询结果
console.log(fields) // 列信息
```

对应关系：

```text
回调版：results → Promise 版：rows（数组第一个元素）
回调版：fields  → Promise 版：fields（数组第二个元素）
```

不写解构：

```js
const result = await conn.query('SELECT * FROM students')

console.log(result[0]) // rows
console.log(result[1]) // fields
```

注意：

- SELECT：`rows` 是数据行数组；
- INSERT/UPDATE/DELETE：第一个元素是 `ResultSetHeader`，不是行数组；
- `execute` 的返回形式一样；
- `fields` 通常可以不接。

#### results 和 fields 的区别

| | `results` / `rows` | `fields` |
|---|---|---|
| 是什么 | 查询到的数据 | 列的定义/元数据 |
| SELECT | 行数组 | 列信息数组 |
| INSERT/UPDATE/DELETE | `ResultSetHeader` | 通常是 `undefined` |
| 用途 | 取数据 | 看列名、类型、表名 |

`fields` 不是“列里的值”，而是描述列：

```js
const [rows, fields] = await conn.query('SELECT * FROM students')

console.log(rows)              // 数据行
console.log(fields.map((f) => f.name)) // 列名
```

即使没有数据，`fields` 仍然有列信息：

```js
SELECT * FROM students WHERE 1 = 0
```

```text
rows   → []
fields → [students_id, name, gender, age, class_name, ...]
```

`fields.length` 是列数；`rows.length` 是行数。

DML 时不要用 `fields.length`：

```js
const [result, fields] = await conn.query(
  'UPDATE students SET age = ? WHERE id = ?',
  [20, 5]
)

console.log(result.affectedRows)
console.log(fields) // 通常 undefined
```

#### 获取所有字段名

不要解析 SQL 字符串，也不要用“从 1 开始找第一个反引号”这种办法。  
`fields` 已经给了列名：

```js
const [rows, fields] = await conn.query('SELECT * FROM students')

const names = fields.map((f) => f.name)
console.log(names)
```

别名和原名：

| 属性 | 含义 |
|---|---|
| `f.name` | 结果里的列名（可能是别名） |
| `f.orgName` | 表里的原始列名 |

```sql
SELECT id AS 学号, name AS 姓名 FROM students
```

```js
fields.map((f) => f.name)    // ['学号', '姓名']
fields.map((f) => f.orgName) // ['id', 'name']
```

只想要字段名、不想要数据：

```js
const [rows, fields] = await conn.query(
  'SELECT * FROM students LIMIT 0'
)

console.log(fields.map((f) => f.name))
```

`LIMIT 0` 不返回数据行，但 `fields` 仍然有列信息。

`console.log(fields)` 看到的是对象数组，属性会连在一起显示；想看清字段名，先 `map`：

```js
console.log(fields.map((f) => f.name))
console.log(fields.map((f) => f.name).join(', '))
```

想同时看原名、类型：

```js
console.table(
  fields.map((f) => ({
    name: f.name,
    orgName: f.orgName,
    type: f.type,
    length: f.length,
  }))
)
```

#### 查表结构

如果还没查数据，只想看表有哪些列：

```js
const [cols] = await conn.query('SHOW COLUMNS FROM students')

console.log(cols.map((c) => c.Field))
```

`SHOW COLUMNS` / `DESCRIBE` 返回的是**行数据**，每行有：

```text
Field, Type, Null, Key, Default, Extra
```

也可以查 `information_schema`：

```js
const [cols] = await conn.query(
  `SELECT COLUMN_NAME
   FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
   ORDER BY ORDINAL_POSITION`,
  [process.env.DB_NAME, 'students']
)

console.log(cols.map((c) => c.COLUMN_NAME))
```

区别：

| 来源 | 拿到的 |
|---|---|
| `fields` | 当前 SELECT 结果的列（含别名） |
| `SHOW COLUMNS` | 表的真实列定义 |
| `information_schema` | 数据库元数据，可参数化查询 |

---

## 4. 安全写法二：`:name` + 对象

### 4.1 开启

```js
const pool = mysql2.createPool({
  // ...
  namedPlaceholders: true,
})
```

`namedPlaceholders` 默认是 `false`；不开就只认 `?`，不认 `:name`。

### 4.2 使用

```js
await pool.execute(
  'INSERT INTO students (students_id, name, age) VALUES (:students_id, :name, :age)',
  { students_id: '2027018', name: '张三', age: 20 }
)
```

对应关系：

```text
:students_id ← object.students_id
:name        ← object.name
:age         ← object.age
```

- 键名必须对上；
- 对象属性顺序无所谓；
- 不开启 `namedPlaceholders`，`:name` 不能正常绑定。

### 4.3 常见错误

```js
await conn.query(
  'DELETE FROM students WHERE name = :name',
  {'疯子'}
)
```

两个问题：

1. `{'疯子'}` 不是合法键值对，必须写 `{ name: '疯子' }`；
2. 没有开启 `namedPlaceholders`，`:name` 不会被绑定。

正确：

```js
const [result] = await conn.query(
  'DELETE FROM students WHERE name = :name',
  { name: '疯子' }
)

console.log(result.affectedRows)
```

不想开命名占位符就用：

```js
const [result] = await conn.query(
  'DELETE FROM students WHERE name = ?',
  ['疯子']
)
```

两种都防注入，`?` 更简单。

### 4.4 `IN (:ids)` 配对象

```js
const ids = rows.map((row) => row[0])

const [selected] = await conn.query(
  'SELECT * FROM students WHERE students_id IN (:ids)',
  { ids }
)
```

当前 mysql2 的 `query` 会把数组展开成列表：

```sql
IN ('a', 'b', 'c')
```

但：

- 需要 `namedPlaceholders: true`；
- 用 `query`；
- `execute` 对 `IN (:ids)` 不可靠，可能查不到；
- `execute` 想用 `IN`，还是生成 `(?, ?, ?)` + 扁平数组。

---

## 5. 安全写法三：`SET ?` + 对象

### 5.1 基本写法

```js
await conn.query(
  'INSERT INTO students SET ?',
  {
    students_id: '2026888',
    name: '王五',
    gender: '女',
    age: 18,
    class_name: '软件技术三班',
  }
)
```

会展开成：

```sql
INSERT INTO students SET
  `students_id` = '2026888',
  `name` = '王五',
  `gender` = '女',
  `age` = 18,
  `class_name` = '软件技术三班'
```

值由驱动转义，是参数化写法的一种。

### 5.2 只在这种上下文展开

- `INSERT ... SET ?`：是；
- `UPDATE ... SET ?`：是；
- `VALUES (?)`：不是，对象会变成字符串/`[object Object]`；
- `WHERE ?`：不是，会变成 `WHERE '[object Object]'`，通常返回空；
- `LIKE ?`：不是模糊查询，要传字符串 `'%张%'`。

```js
// 对
conn.query('INSERT INTO students SET ?', { name: '王五', age: 18 })

// 不对
conn.query('INSERT INTO students (name, age) VALUES (?)', { name: '王五', age: 18 })
```

### 5.3 SET 的几种含义

#### UPDATE 的 SET

```sql
UPDATE students
SET name = '张三', age = 20
WHERE id = 1;
```

改哪些列。

#### INSERT ... SET（MySQL 特有）

```sql
INSERT INTO students
SET students_id = '2026888',
    name = '王五',
    age = 18;
```

等价于：

```sql
INSERT INTO students (students_id, name, age)
VALUES ('2026888', '王五', 18);
```

特点：

- MySQL 特有；
- 单行插入；
- 不用列名列表；
- 多行要用 `VALUES (...), (...)`。

#### SET ? 对象展开

```js
conn.query(
  'INSERT INTO students SET ?',
  { students_id: '2026888', name: '王五', age: 18 }
)
```

驱动展开成 `SET 键 = 值, ...`。

#### 独立 SET 语句

```sql
SET @x = 1;
SET autocommit = 0;
SET SESSION sql_mode = 'STRICT_TRANS_TABLES';
```

设变量/会话配置，不是插入或更新表。

#### SET 类型

```sql
SET('男', '女', '未知')
```

MySQL 的列类型，和 SET 语法不是一回事。

### 5.4 像 Python 的 `**kwargs` 吗

形状像：

```python
insert_student(name="王五", age=18)
```

```js
conn.query('INSERT INTO students SET ?', { name: '王五', age: 18 })
```

都是“名字 → 值”。

但关键区别：

| | Python `**kwargs` | SQL `SET ?` |
|---|---|---|
| 名字是什么 | 函数参数名 | 数据库列名 |
| 名字会进 SQL 吗 | 不会 | 会，成为标识符 |
| 名字可信吗 | 一般安全 | 必须白名单 |
| 值的处理 | Python 对象 | 驱动转义 |

Python 的键只是字典键，不会变成代码；  
SQL 的键会变成列名，用户可控就危险。

### 5.5 SET 是赋值，WHERE 才是条件

```sql
UPDATE students
SET name = 'Tom', age = 18
WHERE id = 1;
```

- `SET name = 'Tom', age = 18`：两列都改；
- `WHERE id = 1`：只改 id=1 的行。

SET 没有“与/或”：

```text
SET a = 1, b = 2   → a 和 b 都赋值
```

WHERE 才有：

```sql
WHERE a = 1 AND b = 2  -- 都满足
WHERE a = 1 OR b = 2   -- 任一满足
```

`WHERE a = 1, b = 2` 不是合法条件写法。

顺序：

```text
UPDATE → SET → WHERE
```

不能：

```sql
UPDATE students
WHERE id = 1
SET name = 'Tom'; -- 错
```

INSERT ... SET 没有 WHERE；DELETE 没有 SET；SELECT 的 WHERE 在 FROM 后。

### 5.6 SET ? + WHERE 的参数必须放同一个数组

正确：

```js
conn.query(
  'UPDATE students SET ? WHERE id = ?',
  [{ name: 'Tom', age: 18 }, 1]
)
```

错误：

```js
conn.query(
  'UPDATE students SET ? WHERE id = ?',
  { name: 'Tom', age: 18 },
  [1]
)
```

`query(sql, values)` 只有两个参数，第三个 `[1]` 不会被当作 WHERE 的值。

结果可能变成：

```sql
UPDATE students SET `name` = 'Tom', `age` = 18 WHERE id = NULL
```

所以改不到行，`affectedRows = 0`。

### 5.7 IDE 对 `SET ?` 的 SQL 语法红叉

WebStorm 可能报：

```text
应为 ':=', '=' 或 '['，得到 'where'
```

它把 `SET ? WHERE ...` 当标准 SQL 解析，不认识 mysql2 的对象展开。

这是 SQL 检查，不是运行错误。mysql2 会先格式化成赋值列表再发给 MySQL。

处理：

- 忽略/关闭 SQL 语法检查；
- 或写显式列：
  ```js
  conn.query(
    'UPDATE students SET name = ?, age = ? WHERE id = ?',
    ['Tom', 18, 1]
  )
  ```

### 5.8 一道选择题

```js
A. query('INSERT INTO users SET ?', {name:'Tom', age:18}, cb)
B. query('INSERT INTO users (name, age) VALUES (' + name + ', ' + age + ')', cb)
C. query('INSERT INTO users (name, age) VALUES ("' + name + '", "' + age + '")', cb)
D. query('INSERT INTO users (name, age) VALUES (?, ?)', cb)
```

答案：**A**。

- A：对象展开，防注入；
- B/C：字符串拼接，不安全；
- D：有 `?` 但没有值数组，参数没绑定。

D 补上 `[name, age]` 也正确，但原题里缺了。

---

## 6. INSERT / UPDATE / DELETE 的 SQL 结构

### 6.1 INSERT：列 + 值

```sql
INSERT INTO students (students_id, name, gender, age, class_name)
VALUES ('2027018', '张三', '男', 20, '软件三班');
```

参数化：

```js
await conn.query(
  'INSERT INTO students (students_id, name, gender, age, class_name) VALUES (?, ?, ?, ?, ?)',
  ['2027018', '张三', '男', 20, '软件三班']
)
```

### 6.2 INSERT ... SET：单行插入

```sql
INSERT INTO students
SET students_id = '2026888',
    name = '王五',
    age = 18;
```

等价于列 + 值，但：

- MySQL 特有；
- 单行；
- 多行还是 `VALUES (...), (...)`。

### 6.3 UPDATE：先 SET 再 WHERE

```sql
UPDATE students
SET age = 21, class_name = '软件二班'
WHERE students_id = '2027018';
```

### 6.4 DELETE：只有 WHERE

```sql
DELETE FROM students
WHERE students_id = '2027018';
```

### 6.5 语法顺序速查

| 语句 | 顺序 |
|---|---|
| INSERT ... VALUES | `INSERT → (列) → VALUES` |
| INSERT ... SET | `INSERT → SET`（无 WHERE） |
| UPDATE | `UPDATE → SET → WHERE` |
| DELETE | `DELETE → WHERE` |
| SELECT | `SELECT → FROM → WHERE` |

### 6.6 插入后返回什么

INSERT 不返回数据行，返回 `ResultSetHeader`：

```js
const [result] = await conn.query(
  'INSERT INTO students (students_id, name) VALUES (?, ?)',
  ['2027018', '张三']
)

console.log(result.affectedRows) // 插入行数
console.log(result.insertId)     // 自增 id
```

详细字段见第 8 章。

---

## 7. 批量插入

### 7.1 显式多组占位符（query/execute 都行）

```js
const sql = `
  INSERT INTO students (students_id, name, gender, age, class_name)
  VALUES (?, ?, ?, ?, ?), (?, ?, ?, ?, ?)
`

const values = [
  '2027018', '张三', '男', 20, '软件三班',
  '2027019', '李四', '女', 21, '软件二班',
]

await pool.execute(sql, values)
```

规则：

- 每组几个 `?` 要对齐；
- 值铺平成一维数组；
- 组数要和 SQL 里的组数一致。

### 7.2 `VALUES ?` + 二维数组（通常 query）

```js
const rows = [
  ['2026001', '张三'],
  ['2026002', '李四'],
]

await pool.query(
  'INSERT INTO students (students_id, name) VALUES ?',
  [rows]
)
```

说明：

- `VALUES ?` 常配二维数组；
- 批量展开通常用 `query`；
- `execute` 不展开二维数组；
- 不要手工拼多行字符串。

### 7.3 动态生成组数

```js
const rows = [
  ['2027018', '张三'],
  ['2027019', '李四'],
]

const placeholders = rows.map(() => '(?, ?)').join(', ')
const sql = `INSERT INTO students (students_id, name) VALUES ${placeholders}`
const values = rows.flat()

await pool.execute(sql, values)
```

- 占位符数量由数组长度生成；
- 值用 `rows.flat()`；
- 组数不要让用户输入决定，避免 SQL 结构被控；
- 数据量大时分批。

### 7.4 一行一行插（最稳，能收集每行 id）

```js
const sql = `
  INSERT IGNORE INTO students
    (students_id, name, gender, age, class_name)
  VALUES (?, ?, ?, ?, ?)
`

const rows = [
  ['2026888', '王五', '女', 18, '软件技术三班'],
  ['2026889', '龙傲天', '女', 18, '软件技术二班'],
]

const insertedIds = []

for (const row of rows) {
  const [result] = await conn.execute(sql, row)

  if (result.affectedRows > 0) {
    insertedIds.push(result.insertId)
  }
}
```

`execute` 的第二个参数必须是这一行的一维数组。

### 7.5 常见错误

错误 1：把执行结果当 SQL：

```js
const sql = await conn.query(
  'INSERT INTO students (...) VALUES (?, ?, ?, ?, ?)'
)
```

`await conn.query(...)` 是执行，不是定义字符串。

错误 2：一组占位符传二维数组：

```js
const sql = 'INSERT INTO students (...) VALUES (?, ?, ?, ?, ?)'

await conn.execute(sql, [
  ['a', 'b', 'c', 'd', 'e'],
  ['f', 'g', 'h', 'i', 'j'],
])
```

一组占位符只能配一维数组；多行要生成多组 `(?, ?, ?, ?, ?)`，或一行一行插。

错误 3：`for...in` 拿下标：

```js
for (let row in rows) {
  await conn.execute(sql, row) // row 是 "0"、"1"
}
```

正确：

```js
for (const row of rows) {
  await conn.execute(sql, row)
}
```

错误 4：把 `affectedRows` 当 id：

```js
ids.push(result.affectedRows) // 错
```

要：

```js
ids.push(result.insertId) // 按 id 查
// 或
ids.push(row[0])          // 按 students_id 查
```

错误 5：重复就 `break`：

```js
if (result.affectedRows <= 0) break // 后面的行都不处理了
```

应该用 `continue`，或只在成功时收集：

```js
if (result.affectedRows > 0) {
  ids.push(result.insertId)
}
```

### 7.6 多行插入注意事项

- 一条 INSERT 通常是一个事务，其中一行失败可能整条失败；
- 有唯一键冲突会报 `ER_DUP_ENTRY`；
- `affectedRows` 是插入行数；
- `insertId` 通常是第一行的自增 id；
- 不要拼上千组，分批。

---

## 8. 插入后的结果与查回

### 8.1 公共返回属性

DML（INSERT/UPDATE/DELETE）返回：

```js
const [result, fields] = await conn.query(...)
```

`result` 是 `ResultSetHeader`，不是数据行。

| 属性 | 含义 | 常见值 |
|---|---|---|
| `affectedRows` | 受影响行数 | INSERT/UPDATE/DELETE 的行数 |
| `insertId` | 自增主键 | INSERT 才有意义，其他通常 0 |
| `changedRows` | 真正变化行数 | 已废弃，建议看 `affectedRows` |
| `fieldCount` | 字段数 | DML 通常 0 |
| `info` | 服务器附加信息 | 可能是空串或统计信息 |
| `warningStatus` | 警告数量 | 0 或更多 |
| `serverStatus` | 服务器状态标志 | 协议层用，业务少用 |

### 8.2 INSERT

| 属性 | 说明 |
|---|---|
| `affectedRows` | 插入行数；`INSERT IGNORE` 被跳过时可能 0 |
| `insertId` | 自增主键，第一行的 id |
| `changedRows` | 通常 0 |
| `info` | 可能包含 `Records/Duplicates/Warnings` |
| `warningStatus` | 警告数 |

```js
const [result] = await conn.execute(
  'INSERT INTO students (students_id, name) VALUES (?, ?)',
  ['2027018', '张三']
)

console.log(result.affectedRows) // 1
console.log(result.insertId)     // 新 id
```

### 8.3 重复插入

普通 INSERT 重复唯一键：

```text
ER_DUP_ENTRY: Duplicate entry '2027018' for key 'students.students_id'
```

处理方式：

- 换唯一值；
- 先查再插；
- 用 `INSERT IGNORE`（冲突跳过）；
- 用 `ON DUPLICATE KEY UPDATE`（冲突更新）。

`INSERT IGNORE` 的坑：

- 冲突行被丢弃；
- `affectedRows` 可能 0；
- `insertId` 可能 0；
- 自增 id 可能已经被消耗，留下空洞。

### 8.4 多行插入的 insertId 不是数组

多行 INSERT 只返回一个 `ResultSetHeader`：

```js
const [result] = await conn.execute(
  'INSERT INTO students (students_id, name) VALUES (?, ?), (?, ?)',
  ['2027018', '张三', '2027019', '李四']
)

console.log(result.insertId)      // 一个数字，通常是第一行 id
console.log(result.affectedRows)  // 插入了几行
```

- `insertId` 是一个数字，不是数组；
- 不会返回每一行的 id；
- 不要假设 id 连续；
- `auto_increment_increment`、触发器、并发、`INSERT IGNORE` 都会让假设失效。

想拿每一行 id：

- 一行一行插，收集每个 `insertId`；
- 或按业务唯一键查；
- 或 MariaDB/PostgreSQL 用 `RETURNING`（MySQL 8.0 没有）。

### 8.5 能不能 INSERT 后直接返回整行

MySQL 8.0 不支持：

```sql
INSERT ... RETURNING *
```

只能：

```text
INSERT → 拿 insertId/唯一键 → SELECT
```

标准封装：

```js
async function insertAndSelect(conn, student) {
  const [result] = await conn.execute(
    'INSERT INTO students (students_id, name, gender, age, class_name) VALUES (?, ?, ?, ?, ?)',
    [
      student.studentsId,
      student.name,
      student.gender,
      student.age,
      student.className,
    ]
  )

  if (result.affectedRows === 0) {
    return null
  }

  const [rows] = await conn.query(
    'SELECT * FROM students WHERE id = ?',
    [result.insertId]
  )

  return rows[0]
}
```

### 8.6 用 id 查还是用 students_id 查

| 用谁 | 适合 |
|---|---|
| `id`（`insertId`） | 只要这次真正新插入的行 |
| `students_id` | 新插入 + 被 `IGNORE` 跳过的旧行都要 |

关键：**存什么就查什么，不能混**。

```js
// 按 id 查
ids.push(result.insertId)
`SELECT * FROM students WHERE id IN (${placeholders})`
```

```js
// 按 students_id 查
ids.push(row[0])
`SELECT * FROM students WHERE students_id IN (${placeholders})`
```

错误：拿 `insertId` 去比 `students_id`，查不到。

### 8.7 动态 `IN (?, ?)`

```js
const ids = rows.map((row) => row[0])
const placeholders = ids.map(() => '?').join(',')

const [selected] = await conn.query(
  `SELECT * FROM students WHERE students_id IN (${placeholders})`,
  ids
)
```

注意：

- `IN` 外面必须有括号；
- 空数组不要执行 `IN ()`；
- 不要把值拼进 SQL；
- `execute` 不自动展开二维数组。

### 8.8 批量插入 + 按 students_id 查回

```js
async function insertStudentsAndSelect(conn, rows) {
  const values = rows.map((row) => [
    row.studentsId,
    row.name,
    row.gender,
    row.age,
    row.className,
  ])

  const placeholders = values.map(() => '(?, ?, ?, ?, ?)').join(', ')

  await conn.execute(
    `INSERT INTO students (students_id, name, gender, age, class_name)
     VALUES ${placeholders}`,
    values.flat()
  )

  const ids = rows.map((row) => row.studentsId)
  if (ids.length === 0) return []

  const idPlaceholders = ids.map(() => '?').join(',')

  const [inserted] = await conn.query(
    `SELECT * FROM students WHERE students_id IN (${idPlaceholders})`,
    ids
  )

  return inserted
}
```

注意：

- `IN (?, ?)` 要按数组长度生成；
- 不要拼 `IN ('...')`；
- 空数组不要执行 `IN ()`；
- `execute` 不自动展开 `IN (?)`；
- 数据量大分批。

`INSERT IGNORE` 的坑：

- 有些 `students_id` 已存在，被跳过；
- 按全部 `students_id` 查，会把原来就存在的行也查出来；
- 不等于“这次新插入的行”。

只要新插入的行：

- 一行一行插，检查 `affectedRows`，收集 `insertId`；
- 或先查已存在，只插新的；
- 或不用 `IGNORE`，让重复报错。

### 8.9 AUTO_INCREMENT 可靠吗

可靠：

- 唯一；
- 递增；
- 并发分配安全。

不可靠：

- 不保证连续；
- 不保证顺序等于提交顺序；
- 不是业务编号。

空洞来源：

- `INSERT IGNORE` 跳过；
- 插入失败；
- 事务回滚；
- 批量插入预留范围；
- 删除行；
- `auto_increment_increment` 不是 1。

拿自己的行：

```js
const [result] = await conn.execute(
  'INSERT INTO students (...) VALUES (?, ?, ?, ?, ?)',
  values
)

const [rows] = await conn.query(
  'SELECT * FROM students WHERE id = ?',
  [result.insertId]
)
```

不要：

```sql
SELECT * FROM students ORDER BY id DESC LIMIT 1;
```

并发时可能查到别人刚插的行。

显示连续编号用：

```sql
SELECT
  ROW_NUMBER() OVER (ORDER BY id) AS 序号,
  id,
  students_id,
  name
FROM students;
```

业务编号（订单号、学号）应单独建字段。

### 8.10 事务封装

如果插入和查询要一个快照：

```js
const conn = await pool.getConnection()

try {
  await conn.beginTransaction()

  const inserted = await insertStudentsAndSelect(conn, rows)

  await conn.commit()
  return inserted
} catch (err) {
  await conn.rollback()
  throw err
} finally {
  conn.release()
}
```

---

## 9. UPDATE / DELETE 返回什么

### 9.1 UPDATE

| 属性 | 说明 |
|---|---|
| `affectedRows` | 默认是**实际发生变化**的行数；启用 `CLIENT_FOUND_ROWS` 时可能是匹配行数 |
| `insertId` | 通常 0，不是被修改行的 id |
| `changedRows` | 已废弃，通常和 `affectedRows` 类似 |
| `info` | 可能包含 `Rows matched: X Changed: Y Warnings: Z` |
| `warningStatus` | 警告数 |

```js
const [result] = await conn.query(
  'UPDATE students SET age = ? WHERE students_id = ?',
  [21, '2027018']
)

console.log(result.affectedRows)
console.log(result.info)
```

如果值改成原值，`affectedRows` 可能是 0。

### 9.2 DELETE

| 属性 | 说明 |
|---|---|
| `affectedRows` | 删除行数 |
| `insertId` | 通常 0 |
| `changedRows` | 通常 0 |
| `info` | 通常空串 |
| `warningStatus` | 警告数 |

```js
const [result] = await conn.query(
  'DELETE FROM students WHERE students_id = ?',
  ['2027018']
)

console.log(result.affectedRows)
```

### 9.3 为什么 DELETE/UPDATE 不返回行

MySQL 的 DELETE/UPDATE 只返回统计头，不返回整行数据。

想看到被删/被改内容：

1. 操作前先 `SELECT`；
2. 事务里先 `SELECT`，确认后再操作；
3. MySQL 8.0 没有 `DELETE ... RETURNING` / `UPDATE ... RETURNING`；
4. MariaDB、PostgreSQL 才有 `RETURNING`。

---

## 10. 输出与 IDE 问题

### 10.1 查询结果不要塞进模板字符串

错误：

```js
console.log(`新增：${ids.length} 条\n${select_newlines}`)
```

输出：

```text
新增：3 条
[object Object],[object Object],[object Object]
```

原因：模板字符串会把对象数组转成字符串。

正确：

```js
console.log(`新增：${ids.length} 条`)
console.log(select_newlines)
```

或：

```js
console.table(select_newlines)
```

或：

```js
console.log(`新增：${ids.length} 条`, select_newlines)
```

### 10.2 JSON.stringify / JSON.parse

```js
console.log(JSON.stringify(select_newlines, null, 2))
```

参数：

- 第二个 `null`：replacer；
- 第三个 `2`：缩进 2 空格。

转回对象：

```js
const json = JSON.stringify(select_newlines)
const restored = JSON.parse(json)
```

注意：

- `undefined`、函数、Symbol 会被忽略；
- `BigInt` 会抛 `TypeError`；
- 循环引用会抛错；
- `Date` 变成 ISO 字符串；
- `NaN` / `Infinity` 变成 `null`；
- `Buffer` 变成 `{type:'Buffer', data:[...]}`；
- 类实例变成普通对象；
- `JSON.parse` 只接受合法 JSON，不能带“新增：...”前缀。

### 10.3 IDE 的 `query` / `execute` 弱警告

WebStorm 可能标：

```text
未解析的函数或方法 query()
未解析的函数或方法 execute()
```

原因：

- `query` ← `QueryableBase` mixin；
- `execute` ← `ExecutableBase` mixin；
- `release()` 是 `PoolConnection` 直接声明的，所以不报。

运行时两者都存在。

处理：

```js
// noinspection JSUnresolvedFunction
const [rows] = await conn.query('SELECT * FROM students')
```

或者普通查询直接用池：

```js
const [rows] = await pool.query('SELECT * FROM students')
```

### 10.4 IDE 的 `SET ?` SQL 红叉

WebStorm 可能把：

```js
conn.query('UPDATE students SET ? WHERE id = ?', [{ name: 'Tom' }, 1])
```

当标准 SQL 解析，报：

```text
应为 ':=', '=' 或 '['，得到 'where'
```

这是 SQL 检查，不是运行错误；mysql2 会先格式化成赋值列表。

处理：

- 忽略/关闭 SQL 语法检查；
- 或写显式列。

---

## 11. 常见错误速查

| 现象 | 根因 | 正确做法 |
|---|---|---|
| `Bind parameters must be array...` | `execute` 传了标量/对象但没开命名占位 | 用数组；命名占位要开 `namedPlaceholders` |
| `Unknown column '2027018'` | 双引号被当标识符 | SQL 字符串值用单引号或 `?` |
| `WHERE id = insertID` 报未知列 | JS 变量没进 SQL | `WHERE id = ?` + `[insertID]` |
| 多行 `execute` 报参数不匹配 | 一组占位符传了二维数组 | 生成多组或一行一行插 |
| `IN ()` 语法错误 | ids 为空 | 先判断 `ids.length > 0` |
| `[object Object]` | 对象进模板字符串 / `VALUES (?)` 传对象 | 分开 `console.log`；`SET ?` 只在 SET 位置 |
| `WHERE id = NULL` | 第三个参数被当 WHERE 值 | `[{...}, 5]` 放同一个数组 |
| 查询结果为空 | `WHERE ?` 配对象 | 用 `WHERE name = :name` 或 `= ?` + 字符串 |
| 跳过行但 id 有空洞 | 自增不连续 | 正常，不要用 id 推算 |
| `insertId` 为 0 | `INSERT IGNORE` 跳过/无自增 | 看 `affectedRows`，用业务键查 |
| `UPDATE` 没有 id 列表 | MySQL 不返回 | 先 SELECT 或事务里查 |

---

## 12. 自测题

1. `?` 占位符配什么？`execute` 能传标量吗？
2. `:name` 要开什么配置？配数组还是对象？
3. `SET ?` 配什么？它在哪些位置会展开？
4. `WHERE ?` 配对象会变成什么？
5. `LIKE ?` 应该传什么？
6. `INSERT ... SET` 和 `INSERT ... VALUES` 的关系？
7. `UPDATE` 的 SET 和 WHERE 分别管什么？
8. 多行插入时 `insertId` 是什么？
9. `INSERT IGNORE` 跳过时 `insertId` 是多少？
10. MySQL 支持 `INSERT ... RETURNING` 吗？
11. 为什么 DELETE 不返回被删的行？
12. `affectedRows` 和 `changedRows` 的区别？
13. `IN (?, ?)` 的占位符怎么生成？
14. 空数组能执行 `IN ()` 吗？
15. `insertId` 和 `students_id` 能混用吗？
16. 自增 id 保证连续吗？
17. 对象数组为什么不能直接塞模板字符串？
18. `JSON.stringify` 有什么坑？
19. `query`/`execute` 的 IDE 弱警告是什么原因？
20. `SET ?` 的 SQL 红叉是运行错误吗？

### 答案

1. 数组；`execute` 位置参数必须数组，不能传标量。
2. `namedPlaceholders: true`；对象。
3. 对象；只在 `INSERT ... SET ?` / `UPDATE ... SET ?`。
4. 变成 `WHERE '[object Object]'`，通常返回空。
5. 字符串模式，如 `'%张%'`。
6. `INSERT ... SET` 是 MySQL 特有的单行写法，等价于列 + 值。
7. SET 改哪些列；WHERE 改哪些行。
8. 一个数字，通常是第一行 id，不是数组。
9. 0。
10. 不支持；MariaDB/PostgreSQL 支持。
11. MySQL 只返回统计头，不返回行数据。
12. `affectedRows` 通用计数；`changedRows` 是 UPDATE 真正变化行数，已废弃。
13. `ids.map(() => '?').join(',')`。
14. 不能，先判断长度。
15. 不能；`insertId` 对应 `id`，`students_id` 对应学号。
16. 不保证，只保证唯一、递增。
17. 模板字符串会调用数组 `toString()`，对象变成 `[object Object]`。
18. `BigInt` 抛错、`Date` 变字符串、`undefined`/函数丢失、循环引用抛错。
19. mysql2 的 mixin 类型解析问题，运行时存在。
20. 不是，是 WebStorm 的 SQL 检查误报。

---

## 13. 速查卡

### 插入

```js
await conn.execute(
  'INSERT INTO students (students_id, name, age) VALUES (?, ?, ?)',
  ['2027018', '张三', 20]
)
```

### 命名占位

```js
// namedPlaceholders: true
await conn.execute(
  'INSERT INTO students (students_id, name, age) VALUES (:students_id, :name, :age)',
  { students_id: '2027018', name: '张三', age: 20 }
)
```

### SET ?

```js
await conn.query(
  'UPDATE students SET ? WHERE id = ?',
  [{ name: '张三', age: 20 }, 1]
)
```

### 批量

```js
const placeholders = rows.map(() => '(?, ?, ?, ?, ?)').join(', ')

await conn.execute(
  `INSERT INTO students (students_id, name, gender, age, class_name)
   VALUES ${placeholders}`,
  rows.flat()
)
```

### 查回

```js
const ids = rows.map((row) => row[0])
const placeholders = ids.map(() => '?').join(',')

const [inserted] = await conn.query(
  `SELECT * FROM students WHERE students_id IN (${placeholders})`,
  ids
)
```

### 结果

```js
result.affectedRows  // 影响行数
result.insertId      // INSERT 自增 id（其他通常 0）
result.info          // 附加信息
```

### 防注入底线

- 值用 `?` / `:name` / `SET ?`；
- 表名、字段名用白名单；
- 不拼字符串；
- `LIKE` 传字符串模式；
- `IN` 动态生成占位符，空数组先判断；
- 插入后按 `id` 或业务唯一键 SELECT。

---

## 14. 一句话总结

> **SQL 结构写死，值交给占位符；`?` 配数组，`:name` 配对象，`SET ?` 只在 SET 位置展开；插入只返回统计头，要整行就按 id/唯一键再 SELECT。**

返回：[00-MySQL作业笔记导航.md](00-MySQL作业笔记导航.md)

更新时间：2026-12-08
