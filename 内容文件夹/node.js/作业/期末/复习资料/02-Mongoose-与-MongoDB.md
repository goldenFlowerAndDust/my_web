# Mongoose + MongoDB — 数据库操作全解

> 基于本项目（express_cms + simple-shop-admin）逐行拆解，所有方法和属性都写清楚了。

---

## 第一步：引入 Mongoose

```javascript
const mongoose = require('mongoose')
```

**这是啥意思？**  
`mongoose` 是 Node.js 操作 MongoDB 数据库的库，它帮你把 MongoDB 的操作变得像操作 JavaScript 对象一样简单。

可以这样理解：
- **MongoDB** = 数据库本身（仓库）
- **Mongoose** = 仓库的管理员（帮你取货、存货、盘点）

---

## 第二步：连接数据库

### mongoose.connect() — 连接数据库

**本项目中（core.js）：**

```javascript
const mongoose = require('mongoose')
const config = require('../config/config')

mongoose.connect(config.dbUrl, {
    useNewUrlParser: true,
    useUnifiedTopology: true
}, function(err) {
    if (err) {
        console.log(err)
        return
    }
    console.log('数据库连接成功')
})
```

**白话：** 告诉 Mongoose 数据库在哪（`mongodb://127.0.0.1:27017/express_cms`），然后建立连接。连接成功就打印"数据库连接成功"，连接失败就打印错误信息。

| 参数 | 说明 |
|------|------|
| `config.dbUrl` | 数据库连接地址，格式：`mongodb://IP:端口/数据库名` |
| `{ useNewUrlParser: true }` | 使用新的 URL 解析器（老版本需要） |
| `{ useUnifiedTopology: true }` | 使用新的拓扑引擎（老版本需要） |
| 回调函数 | 连接成功或失败后执行，`err` 参数表示是否有错误 |

**连接地址的格式：**

```
mongodb://127.0.0.1:27017/数据库名
mongodb://localhost:27017/数据库名
```

| 部分 | 说明 |
|------|------|
| `mongodb://` | 协议头，告诉程序这是 MongoDB 连接 |
| `127.0.0.1` | 数据库服务器地址，本地就是 `127.0.0.1` 或 `localhost` |
| `27017` | MongoDB 默认端口 |
| `/express_cms` | 数据库名称 |

**simple-shop-admin 中的写法（更现代）：**

```javascript
const MONGO_URI = 'mongodb://127.0.0.1:27017/simple-shop'

await mongoose.connect(MONGO_URI)
console.log('MongoDB 已连接：' + MONGO_URI)
```

**demo 中的写法：**

```javascript
mongoose.connect('mongodb://localhost:27017/mydb')
    .then(() => console.log('✅ MongoDB 连接成功'))
    .catch(err => console.error('❌ 连接失败:', err))
```

---

## 第三步：定义 Schema（数据表结构）

Schema 就是"数据的结构定义"，告诉 MongoDB 这张表有哪些字段，每个字段是什么类型。

### mongoose.Schema — 定义数据结构

**本项目中（managerModel.js）：**

```javascript
let ManagerSchema = mongoose.Schema({
    username: { type: String },         // 用户名，字符串
    password: { type: String },         // 密码，字符串
    email: { type: String },            // 邮箱，字符串
    mobile: { type: String },           // 手机号，字符串
    status: { type: Number, default: 1 },  // 状态，数字，默认值为 1
    login_time: { type: Number },       // 登录时间，时间戳
    add_time: { type: Number }          // 添加时间，时间戳
})
```

**simple-shop-admin 中（models.js）：**

```javascript
const productSchema = new mongoose.Schema({
    name: String,          // 商品名称
    category: String,      // 分类
    price: Number,         // 价格
    stock: Number,         // 库存
    description: String,   // 描述
    image: String,         // 图片地址
    onSale: Boolean,       // 是否上架，true=上架，false=下架
}, { timestamps: true })  // 自动添加 createdAt 和 updatedAt 字段
```

**白话：** Schema 就是表结构的"蓝图"。定义好了之后，Mongoose 就知道每条数据长什么样。

| 数据类型 | JavaScript 类型 | 说明 |
|---------|----------------|------|
| `String` | `string` | 字符串，存文字 |
| `Number` | `number` | 数字，存整数和小数 |
| `Boolean` | `boolean` | 布尔值，true 或 false |
| `Date` | `Date` | 日期时间 |
| `Array` | `[]` | 数组 |
| `ObjectId` | `ObjectId` | 文档的唯一 ID |
| `Mixed` | `Object` | 任意类型 |

| Schema 选项 | 说明 |
|------------|------|
| `type: String` | 字段类型 |
| `required: true` | 必填字段 |
| `default: 值` | 默认值 |
| `min: 值` | 最小值（Number 类型） |
| `max: 值` | 最大值（Number 类型） |
| `{ timestamps: true }` | 自动添加 `createdAt` 和 `updatedAt` 字段 |

**demo 中的完整示例：**

```javascript
const userSchema = new mongoose.Schema({
    username: { type: String, required: true },  // 必填
    age: { type: Number, min: 18 },              // 最小 18 岁
    createdAt: { type: Date, default: Date.now } // 创建时间，默认当前时间
})
```

---

## 第四步：创建 Model（数据库操作对象）

Model 是从 Schema 编译出来的"数据库操作对象"，所有增删改查都靠它。

### mongoose.model() — 编译 Model

**本项目中（managerModel.js）：**

```javascript
module.exports = mongoose.model('Manager', ManagerSchema, 'manager')
```

**simple-shop-admin 中（models.js）：**

```javascript
module.exports = mongoose.model('Product', productSchema)
```

**demo 中（app.js）：**

```javascript
const User = mongoose.model('User', userSchema)
```

| 参数 | 说明 | 本项目中的值 |
|------|------|-------------|
| 第一个参数 | Model 名称（首字母大写） | `'Manager'`、`'Product'`、`'User'` |
| 第二个参数 | 对应的 Schema | `ManagerSchema`、`productSchema`、`userSchema` |
| 第三个参数（可选） | 集合名称（复数小写） | `'manager'`、`'nav'` |

**白话：** `mongoose.model()` 把 Schema 变成一个"操作对象"，之后就可以用这个对象来操作数据库了。

> **注意：** 第三个参数（集合名称）可以不传。如果不传，Mongoose 会自动用 Model 名称的复数小写形式。
> - Model 名称 `'Manager'` → 集合名 `'managers'`
> - Model 名称 `'Nav'` → 集合名 `'navs'`
> - 如果传了 `'manager'`，就强制用这个集合名

---

## 第五步：增（Create）

### 方法一：new + save

```javascript
const NavModel = require('./navModel')

// 创建一条导航
var nav = new NavModel({
    title: '首页',
    url: 'www.itying.com'
})
await nav.save()  // 保存到数据库
```

**白话：** 先 `new` 一个对象，填好数据，然后调用 `save()` 方法保存到数据库。

### 方法二：Model.create()

```javascript
await NavModel.create({
    title: '导航',
    url: 'www.test.com'
})
```

**白话：** 一步到位，直接创建并保存。比 `new + save` 更简洁。

### 方法三：Model.insertMany() — 批量插入

**本项目中（seed.js）：**

```javascript
await Product.insertMany(buildDocs())  // 批量插入 20 条数据
```

**白话：** 一次插入多条数据，比循环插入快。

---

## 第六步：查（Read）

### Model.find() — 查询所有/条件查询

```javascript
// 查询所有导航
const navs = await NavModel.find()

// 查询状态为 1 的导航
const navs = await NavModel.find({ status: 1 })

// 查询标题包含"首页"的导航（正则查询）
const navs = await NavModel.find({ title: { $regex: '首页', $options: 'i' } })
```

| 参数 | 说明 |
|------|------|
| `{}` | 空对象 = 查询所有 |
| `{ status: 1 }` | 查询 status 等于 1 的记录 |
| `{ title: { $regex: '首页', $options: 'i' } }` | 正则查询，`$regex` 是正则表达式，`$options: 'i'` 表示不区分大小写 |

**常用查询操作符：**

| 操作符 | 作用 | 示例 |
|--------|------|------|
| `$eq` | 等于 | `{ price: { $eq: 100 } }` |
| `$gt` | 大于 | `{ price: { $gt: 100 } }` |
| `$gte` | 大于等于 | `{ price: { $gte: 100 } }` |
| `$lt` | 小于 | `{ price: { $lt: 100 } }` |
| `$lte` | 小于等于 | `{ price: { $lte: 100 } }` |
| `$ne` | 不等于 | `{ price: { $ne: 100 } }` |
| `$in` | 在数组中 | `{ price: { $in: [10, 20, 30] } }` |
| `$regex` | 正则匹配 | `{ title: { $regex: '手机' } }` |
| `$options` | 正则选项 | `{ $options: 'i' }` 不区分大小写 |

### Model.findOne() — 查询第一条

```javascript
const nav = await NavModel.findOne({ title: '首页' })
```

**白话：** 只返回第一条匹配的记录，返回的是一个对象（不是数组）。

### Model.findById() — 按 ID 查询

```javascript
const nav = await NavModel.findById('507f1f799e1f166111111111')
```

**白话：** 根据文档的 `_id` 字段查询，返回一个对象。

### Model.countDocuments() — 统计数量

```javascript
// 总数量
const total = await Product.countDocuments()

// 条件统计（上架的商品数量）
const onSale = await Product.countDocuments({ onSale: true })
```

**白话：** 统计符合条件的记录有多少条。

---

## 第七步：改（Update）

### Model.updateOne() — 更新一条记录

```javascript
await NavModel.updateOne(
    { title: '首页' },           // 条件：找到标题为"首页"的记录
    { $set: { title: '新首页' } } // 更新：把 title 改成"新首页"
)
```

| 参数 | 说明 |
|------|------|
| 第一个参数 | 查询条件，找到要更新的记录 |
| 第二个参数 | 更新内容，`$set` 表示设置某个字段的值 |

**常用更新操作符：**

| 操作符 | 作用 | 示例 |
|--------|------|------|
| `$set` | 设置字段值 | `{ $set: { title: '新标题' } }` |
| `$unset` | 删除字段 | `{ $unset: { oldField: '' } }` |
| `$inc` | 递增/递减 | `{ $inc: { stock: -1 } }` |

### Model.findByIdAndUpdate() — 按 ID 更新并返回新值

```javascript
const product = await Product.findByIdAndUpdate(
    req.params.id,           // 要更新的 ID
    data,                    // 更新的数据
    { new: true }            // 返回更新后的新值（默认返回旧值）
)
```

| 参数 | 说明 |
|------|------|
| 第一个参数 | 要更新的文档 ID |
| 第二个参数 | 要更新的数据 |
| 第三个参数（选项） | `{ new: true }` 表示返回更新后的新值 |

**白话：** 根据 ID 找到记录，更新数据，然后把更新后的新记录返回。

### Model.findOneAndUpdate() — 按条件更新并返回新值

```javascript
const nav = await NavModel.findOneAndUpdate(
    { title: '首页' },
    { $set: { title: '新首页' } },
    { new: true }
)
```

---

## 第八步：删（Delete）

### Model.deleteOne() — 删除一条记录

```javascript
await NavModel.deleteOne({ _id: id })
```

**白话：** 根据条件删除一条记录。

### Model.findByIdAndDelete() — 按 ID 删除并返回被删除的记录

```javascript
const nav = await NavModel.findByIdAndDelete(id)
```

**白话：** 根据 ID 找到并删除，同时返回被删除的那条记录。

### Model.findOneAndDelete() — 按条件删除并返回被删除的记录

```javascript
const nav = await NavModel.findOneAndDelete({ title: '首页' })
```

### Model.deleteMany() — 删除多条记录

**本项目中（seed.js）：**

```javascript
await Product.deleteMany({})  // 清空所有数据
```

**白话：** 根据条件删除所有匹配的记录，`{}` 表示清空全部。

---

## 第九步：分页查询（项目实战）

**simple-shop-admin 中的完整分页：**

```javascript
productRouter.get('/', wrap(async (req, res) => {
    // 1. 获取页码
    const page = Math.max(1, Number(req.query.page) || 1)
    const pageSize = 8  // 每页 8 条

    // 2. 构建查询条件
    const filter = {}
    if (req.query.keyword) filter.name = { $regex: req.query.keyword, $options: 'i' }
    if (req.query.status === 'on') filter.onSale = true
    if (req.query.status === 'off') filter.onSale = false

    // 3. 并行查询（同时查列表和总数）
    const [list, total] = await Promise.all([
        Product.find(filter)
            .sort({ createdAt: -1 })          // 按创建时间倒序
            .skip((page - 1) * pageSize)       // 跳过前面的
            .limit(pageSize),                   // 取 pageSize 条
        Product.countDocuments(filter)        // 查询总数
    ])

    // 4. 返回结果
    res.json({
        list,              // 当前页的数据
        total,             // 总记录数
        page,              // 当前页码
        pageSize,          // 每页条数
        totalPages: Math.max(1, Math.ceil(total / pageSize))  // 总页数
    })
}))
```

**白话：**
1. 先拿到页码（`req.query.page`），默认为 1
2. 构建查询条件（关键词搜索、状态筛选）
3. 用 `skip` 跳过前面的记录，`limit` 限制每页条数，`sort` 排序
4. 同时查列表和总数（`Promise.all` 并行）
5. 返回分页数据

**分页核心方法：**

| 方法 | 作用 | 公式 |
|------|------|------|
| `.skip(n)` | 跳过 n 条记录 | `skip = (page - 1) * pageSize` |
| `.limit(n)` | 只返回 n 条记录 | `limit = pageSize` |
| `.sort({ 字段: 1/-1 })` | 排序 | `1` = 升序，`-1` = 降序 |

---

## 第十步：聚合查询（高级）

**simple-shop-admin 中统计总库存：**

```javascript
const stock = await Product.aggregate([
    {
        $group: {
            _id: null,
            value: { $sum: '$stock' }
        }
    }
])
```

**白话：** `aggregate` 是 MongoDB 的高级查询，可以对数据进行"分组求和"、"分组统计"等操作。

| 阶段 | 作用 |
|------|------|
| `$group` | 分组统计 |
| `$match` | 过滤（类似 find） |
| `$sort` | 排序 |
| `$limit` | 限制数量 |
| `$project` | 字段投影（选择要返回的字段） |
| `$sum` | 求和 |
| `$avg` | 求平均 |
| `$count` | 统计数量 |

---

## 第十一步：Model 实例方法

### instance.save() — 保存实例

```javascript
const nav = new NavModel({ title: '首页' })
await nav.save()  // 保存到数据库
```

**白话：** `new` 出来的对象不会自动保存到数据库，必须调用 `save()`。

### instance.isNew — 判断是否是新记录

```javascript
const nav = new NavModel({ title: '首页' })
console.log(nav.isNew)  // true，刚创建的

await nav.save()
console.log(nav.isNew)  // false，已经保存到数据库了
```

---

## 第十二步：项目中的 Model 文件结构

**本项目（express_cms）的 Model 结构：**

```
model/
├── core.js       # 数据库连接（只负责连库）
├── managerModel.js  # 管理员模型
├── navModel.js      # 导航模型
└── tools.js         # 工具函数（文件上传）
```

**core.js（数据库连接）：**

```javascript
const mongoose = require('mongoose')
const config = require('../config/config')

mongoose.connect(config.dbUrl, {
    useNewUrlParser: true,
    useUnifiedTopology: true
}, function(err) {
    if (err) {
        console.log(err)
        return
    }
    console.log('数据库连接成功')
})

module.exports = mongoose  // 导出 mongoose 对象，其他 Model 文件直接 require
```

**白话：** `core.js` 只负责连接数据库，然后导出 `mongoose` 对象。其他 Model 文件 `require('./core')` 拿到 mongoose 后，就可以用它来定义 Schema 和编译 Model。

**managerModel.js（管理员模型）：**

```javascript
const mongoose = require('./core')  // 引入 mongoose

let ManagerSchema = mongoose.Schema({
    username: { type: String },
    password: { type: String },
    email: { type: String },
    mobile: { type: String },
    status: { type: Number, default: 1 },
    login_time: { type: Number },
    add_time: { type: Number }
})

module.exports = mongoose.model('Manager', ManagerSchema, 'manager')
```

**白话：** 先引入 mongoose，然后定义 Schema（表结构），最后用 `mongoose.model()` 编译成 Model 并导出。路由文件只需要 `require('./model/managerModel')` 就能使用这个 Model 来操作数据库。

---

## Mongoose 方法速查表

### 连接

| 方法 | 作用 | 示例 |
|------|------|------|
| `mongoose.connect(url, options, callback)` | 连接数据库 | `mongoose.connect('mongodb://localhost:27017/mydb')` |

### Schema

| 方法/属性 | 作用 | 示例 |
|-----------|------|------|
| `mongoose.Schema({})` | 定义数据结构 | `new mongoose.Schema({ name: String })` |
| `Schema.options.timestamps` | 自动添加 createdAt/updatedAt | `{ timestamps: true }` |

### Model（查询）

| 方法 | 作用 | 返回值 | 示例 |
|------|------|--------|------|
| `Model.find()` | 查询所有 | 数组 | `User.find()` |
| `Model.find(条件)` | 条件查询 | 数组 | `User.find({ age: 25 })` |
| `Model.findOne()` | 查询第一条 | 对象 | `User.findOne({ name: '张三' })` |
| `Model.findById()` | 按 ID 查询 | 对象 | `User.findById(id)` |
| `Model.countDocuments()` | 统计数量 | 数字 | `User.countDocuments()` |
| `Model.aggregate()` | 聚合查询 | 数组 | `Product.aggregate([...])` |

### Model（增）

| 方法 | 作用 | 示例 |
|------|------|------|
| `new Model(数据).save()` | 创建并保存 | `new User({ name: '张三' }).save()` |
| `Model.create(数据)` | 创建并保存 | `User.create({ name: '张三' })` |
| `Model.insertMany(数组)` | 批量插入 | `User.insertMany([...])` |

### Model（改）

| 方法 | 作用 | 返回值 | 示例 |
|------|------|--------|------|
| `Model.updateOne(条件, 更新)` | 更新一条 | 影响的文档数 | `User.updateOne({ name: '张三' }, { $set: { age: 26 } })` |
| `Model.findByIdAndUpdate()` | 按 ID 更新 | 更新后的对象 | `User.findByIdAndUpdate(id, data, { new: true })` |
| `Model.findOneAndUpdate()` | 按条件更新 | 更新后的对象 | `User.findOneAndUpdate({ name: '张三' }, { $set: { age: 26 } })` |

### Model（删）

| 方法 | 作用 | 返回值 | 示例 |
|------|------|--------|------|
| `Model.deleteOne(条件)` | 删除一条 | 影响的文档数 | `User.deleteOne({ name: '张三' })` |
| `Model.findByIdAndDelete()` | 按 ID 删除 | 被删除的对象 | `User.findByIdAndDelete(id)` |
| `Model.findOneAndDelete()` | 按条件删除 | 被删除的对象 | `User.findOneAndDelete({ name: '张三' })` |
| `Model.deleteMany(条件)` | 删除多条 | 影响的文档数 | `User.deleteMany({})` |

### 实例方法

| 方法 | 作用 | 示例 |
|------|------|------|
| `instance.save()` | 保存实例 | `user.save()` |
| `instance.isNew` | 是否新记录 | `user.isNew` |

### 链式方法

| 方法 | 作用 | 示例 |
|------|------|------|
| `.sort({ 字段: 1/-1 })` | 排序 | `.sort({ createdAt: -1 })` |
| `.skip(n)` | 跳过 n 条 | `.skip((page-1) * pageSize)` |
| `.limit(n)` | 限制 n 条 | `.limit(8)` |
| `.populate('字段')` | 关联查询 | `.populate('userId')` |

---

> **考试重点：**
> 1. `mongoose.connect()` 连接数据库
> 2. `mongoose.Schema()` 定义数据结构
> 3. `mongoose.model()` 编译 Model
> 4. CRUD：`find()`、`create()`、`updateOne()`、`deleteOne()`
> 5. 分页：`skip()` + `limit()` + `sort()`
> 6. 正则查询：`$regex` + `$options`
> 7. `Promise.all()` 并行查询列表和总数
