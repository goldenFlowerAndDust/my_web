# 第十三节课｜MongoDB 学习进度

> 记录日期：2026-12-15（2026-12-16 整理）
> 用途：给接手的对话快速对齐进度，**不用再从安装、数据库概念重讲**。
> 代码文件：`D:\GitHub\my_web\内容文件夹\node.js\课堂\第十三节课——mongodb\chapter7\自己写的\DUDa_Manage\使用mongodb连接数据库.mjs`
> 运行环境：MongoDB 7.0.45，服务名 `MongoDB`，地址 `mongodb://127.0.0.1:27017`，**暂未开启认证**；Node v24.20.0，`mongodb` 驱动 `^7.10.0`；数据库名示例 `myMongoDB`，集合名示例 `user`。

## 一句话进度

**已能独立写通 Node.js（ESM/.mjs）连接 MongoDB + 选库 + 判断/创建集合 + 插入单条/多条文档；概念上已经搞清数据库、集合、文档、`_id`、查询游标和 MySQL 的区别。下一位可以直接从“查询 → 更新/删除 → 唯一索引”的实操接着教，不用回头讲连接和建库。**

## 状态标记

- ✅ **已掌握**：自己写过、跑通过，能讲清为什么
- 🟡 **已理解**：问答/示例里明白了，但还没有自己独立写代码
- ⬜ **未学**：还没开始

## 知识点清单

| 知识点 | 状态 | 说明 |
|---|---|---|
| `new MongoClient(url)` 创建连接对象（类似 mysql2 的连接池） | ✅ | 与 `mysql.createPool` 对应；一个进程/脚本一个即可 |
| `await client.connect()` 真正连接；`client.close()` 关闭 | ✅ | 放在 `try … finally` 里 |
| 数据库 / 集合 / 文档的层级；集合≈表但没有固定字段 | ✅ | 集合里每个文档字段可以不同；同名字段可重复出现 |
| `client.db('库名')` 选库（类似 `use`），**本身不创建** | ✅ | `AppName` → `myMongoDB` |
| `db.collection('集合名')` 只取集合对象，**不创建、不检查、不报错** | ✅ | 之前误以为会创建/报错，已纠正 |
| `db.createCollection('集合名')` 显式创建集合；库不存在会一起创建 | ✅ | 返回 Promise\<Collection\>，**必须 `await`**；结果是集合对象，可直接 `.insertOne()` |
| 数据库没有单独的“创建数据库”方法；库随第一个集合/写入出现 | ✅ | `use` 之后仍要建集合或写入；`find` 不会创建 |
| 集合已存在时再次 `createCollection` 会报 `NamespaceExists` | ✅ | 当前代码用 `db.listCollections({ name }).toArray()` 先判断，已存在就 `db.collection()` 复用 |
| `insertOne(文档, 可选选项)`；会自动建库+集合、自动生成 `_id` | ✅ | 返回值里有 `acknowledged`、`insertedId` |
| `insertMany([文档, ...], 可选选项)` | ✅ | 第一参数必须是**文档数组**；返回 `insertedCount` + `insertedIds`（按数组下标映射的对象）；`ordered` 默认 `true` |
| `_id` 是主键：每个文档必须有、不能关闭、重复 `_id` 必报 `E11000` | 🟡 | 理解概念；`_id` 可以是字符串/ObjectId 等，默认驱动生成 ObjectId；IDE 默认类型可能只显示 ObjectId，`_id:'zhangsan'` 运行时可接受；还没自己完整测重复插入 |
| 其他字段可重复、可缺失；默认不唯一，需要时才建唯一索引 | 🟡 | `createIndex({ email: 1 }, { unique: true })` 已讲过，未实写 |
| `insertOne` 不做替换：同 `_id` 报错，不同 `_id` 新增一条 | 🟡 | 若要“存在就更新、不存在就插入”，用 `updateOne(..., { upsert: true })` / `replaceOne`，未实写 |
| `find({条件})` 返回 FindCursor；`await …find().toArray()` 才得到数组 | 🟡 | 明白了游标是按需分批取结果；Node 里要 `console.log(await …)` 才会显示；条件可省略，`find()` = `find({})` 查全部，字段不需要预先定义 |
| `findOne()` 返回单个文档或 `null`；`for await (const doc of cursor)` 可逐条遍历 | 🟡 | 看过示例，未实写 |
| 查询条件：`{ age: { $gte: 18 } }`、`$in`、`$ne`、`$regex`、`$exists`、嵌套字段、数组包含 | 🟡 | 知道写法；需练习 |
| 排序/分页：`sort()`、`limit()`、`$skip`；`countDocuments()` | 🟡 | 知道写法；需练习 |
| 更新/删除：`updateOne` / `updateMany`、`$set` / `$unset`、`deleteOne` / `deleteMany` | 🟡 | 知道写法；需练习；`$set` 只更新指定字段，其他字段保留；字段不存在会新增，字段为 `null` 会覆盖；filter 是一个对象但可放多个字段/操作符（隐式 AND）；`updateOne` 只改第一条匹配，`updateMany` 改全部匹配；条件可用任意字段；`updateOne` 返回 `matchedCount` / `modifiedCount`；动态字段名用 `{ [field]: value }` 且要白名单 |
| `db.command({ ... })`：通用命令入口（执行 MongoDB 命令，**不是 SQL**） | 🟡 | 知道用途，未实写 |
| MySQL 与 MongoDB 是两套独立数据库，数据不互通；可在同一 Node 项目同时连接 | ✅ | MySQL 用 `mysql2`，MongoDB 用 `mongodb`；端口 3306 / 27017 |
| mysql2 的 `query(sql)` 在 MongoDB 没有一一对应；每种操作有自己的方法 | ✅ | 查询用 `find`/`findOne`；写入、更新、删除各用对应方法 |
| 账号认证 / 密码 / `authSource` / 权限角色 | ⬜ | 主人明确**先不管密码**；当前服务未开启认证，只监听 `127.0.0.1`；以后要做再按“管理员用户 + 业务用户 + 开 `security.authorization` + 重启”的步骤来 |
| 聚合（aggregate）、索引优化、事务、关系建模 | ⬜ | 还没开始 |

## 当前可运行的代码（已加入“集合存在则复用”的判断）

```js
import { MongoClient } from 'mongodb';

const url = 'mongodb://127.0.0.1:27017';
const AppName = 'myMongoDB';      // 数据库名
const collectionName = 'user';    // 集合名

const client = new MongoClient(url);

try {
  await client.connect();

  const db = client.db(AppName);  // 选库（不创建）

  const exists = await db.listCollections({ name: collectionName }).toArray();
  const users = exists.length
    ? db.collection(collectionName)
    : await db.createCollection(collectionName); // 显式创建集合，库也随之创建

  const newTxt = await users.insertOne({ name: '张三' });
  console.log(newTxt);

  const manyTxt = await users.insertMany([
    { 年龄: 18 },
    { 地址: '江西省吉安市' },
  ]);
  console.log(manyTxt);
} catch (error) {
  console.log(error.message);
} finally {
  await client.close();
}
```

## 已踩过并纠正的坑

1. 写成 `client.ab(AppName)` → 正确是 **`client.db(AppName)`**；`ab` 只是变量名。
2. `const users = db.createCollection(...)` 漏 `await` → `users` 是 Promise，报 `users.insertOne is not a function`。
3. 以为 `db.collection()` 会创建集合或报错 → 不会；它只是取集合对象。
4. 以为 `client.db()`/`use` 就能建库 → 不会；要 `createCollection` 或写入。
5. `find()` 直接当数组用 → 它是游标；要 `await …toArray()`（或 `findOne` / 逐条遍历）。
6. 以为 `insertOne` 能替换重复数据 → 不能；`_id` 相同报 `E11000`，否则新增。
7. 以为 `_id` 可以关掉 → 不能；每个文档都必须有唯一 `_id`。
8. 重复运行 `insertOne` / `insertMany` → 每次都会新增文档：`_id` 是新的，`name` 等字段没有唯一约束；要“重复运行不重复插入”，需要唯一索引 + `upsert` / `replaceOne` 或先查再插。
9. 清空方式别混：`deleteMany({})` 只删文档、集合还在；`collection.drop()` 连集合一起删；`db.dropDatabase()` 删整个库。`drop()` 只删当前这个集合，不会删同库的其他集合；看到客户端里还有空集合时，先刷新/重连，并确认连接的是同一个 `host:port` 和数据库。`insertMany()` 返回的 `insertedIds` 是“下标→id”的映射对象，不是数据库里剩下的数据。
10. `_id:'zhangsan'` 这种字符串 `_id`：MongoDB 运行时允许；WebStorm/TS 可能提示 “string 不能赋给 ObjectId”，因为 `Collection<Document>` 默认把 `_id` 推成 `ObjectId`。`forceServerObjectId:false` 不是“允许字符串”的开关；重复用同一个 `_id` 会报 `E11000`。
11. 用 `if (!await users.find({ name: '王五' }))` 判断是否存在 → 错；`find()` 返回游标对象，永远 truthy。用 `findOne()` 判断 `null`，或 `find(...).toArray()` 后看 `length`。

## 下一步建议（接手对话可直接照这个顺序）

1. **查询实操**：`find({})` → `toArray()`，再加条件（`$gt`、`$in`、`$regex`）、`sort/limit`、`findOne`、`countDocuments`。
2. **更新/删除**：`updateOne` + `$set`/`$inc`、`deleteOne`、`upsert`、`replaceOne`；强调——修改已有文档不能靠再次 `insertOne`。
3. **唯一索引**：`createIndex({ email: 1 }, { unique: true })`，配合重复插入看 `E11000`。
4. **游标进阶**：大数据量用 `for await (const doc of cursor)`，不要动不动就 `toArray()`。
5. **认证**：等主人要开时再做，当前别动认证配置。
