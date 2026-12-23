# Express 框架 — 从零开始搞懂

> 基于本项目（express_cms + simple-shop-admin）逐行拆解，所有方法和属性都写清楚了。

---

## 第一步：引入 Express

```javascript
const express = require('express')
```

**这是啥意思？**  
`require` 是 Node.js 自带的方法，用来引入别人写好的模块。`express` 就是我们要用的 web 框架，装好之后就能用了。

---

## 第二步：创建应用对象

```javascript
const app = express()
```

**这是啥意思？**  
`express()` 是一个函数，调用它之后会返回一个 `app` 对象。这个 `app` 就是你整个网站的"总控台"，所有路由、中间件、配置都要通过它来操作。

可以把它想象成一个餐厅：
- `app` = 餐厅老板
- 路由 = 菜单（客人点啥菜）
- 中间件 = 服务员（处理每一步）
- 响应 = 上菜（给客人结果）

---

## 第三步：配置应用

### app.set() — 设置应用参数

```javascript
app.set('view engine', 'ejs')    // 设置模板引擎为 ejs
app.set('views', './views')      // 设置模板文件存放的目录
```

| 参数 | 作用 | 本项目中的值 |
|------|------|-------------|
| `view engine` | 指定用哪个模板引擎渲染页面 | `'ejs'` |
| `views` | 模板文件放在哪个文件夹 | `'./views'` |

**白话：** 告诉 Express 你用了什么模板引擎，模板文件放在哪。

---

## 第四步：注册中间件

中间件就是"请求到来时先做的事情"，比如解析数据、处理跨域、保存登录状态。

### app.use() — 注册中间件（最核心的方法）

```javascript
app.use(express.json())              // 解析 JSON 数据
app.use(express.urlencoded())        // 解析表单数据
app.use(cors({ origin: true, credentials: true }))  // 处理跨域
app.use(session({...}))              // 管理登录状态
app.use(express.static('./public'))  // 提供静态文件
```

**白话：** `app.use()` 就像安检门，所有请求进来都要先过这道门，中间件在这里做处理。

**注意：** 中间件的执行顺序很重要！先注册先执行，顺序错了会出问题。

### 内置中间件详解

| 中间件 | 作用 | 什么时候用 |
|--------|------|-----------|
| `express.json()` | 把 JSON 格式的请求体解析成 JS 对象 | API 接口接收 JSON 数据 |
| `express.urlencoded()` | 把表单数据解析成 JS 对象 | 普通表单提交 |
| `express.static(path)` | 把某个目录变成静态资源目录 | 放 CSS/JS/图片 |
| `cors(options)` | 允许跨域请求 | 前端和后端不在同一个域名 |

**express.urlencoded() 的参数（常用）：**

```javascript
app.use(express.urlencoded({ extended: true }))
```

| 参数 | 默认值 | 作用 |
|------|--------|------|
| `extended` | `true` | `true` 用 `qs` 模块解析（支持嵌套对象），`false` 用 `querystring` 模块（只支持简单键值对） |

---

## 第五步：定义路由（核心中的核心）

路由就是"根据不同的 URL，做不同的事情"。

### app.get() — 处理 GET 请求

```javascript
app.get('/', (req, res) => {
    res.send('首页')
})
```

| 部分 | 说明 |
|------|------|
| `'/'` | URL 路径，`/` 代表网站首页 |
| `(req, res) => {}` | 回调函数，请求来了就执行 |
| `req` | **Request** 请求对象，客户端发来的信息 |
| `res` | **Response** 响应对象，你要返回给客户端的东西 |
| `res.send()` | 把内容发送给客户端 |

**白话：** 客人访问 `/`（首页）时，给他返回"首页"两个字。

### app.post() — 处理 POST 请求

```javascript
app.post('/doLogin', (req, res) => {
    console.log(req.body)  // 拿到表单提交的数据
    res.send('登录成功')
})
```

**白话：** 客人提交表单（POST 请求）到 `/doLogin`，你拿到表单数据，处理完之后告诉他结果。

> **GET vs POST 区别：**
> - GET：查询数据，URL 里能看到参数，不安全
> - POST：提交数据，参数在请求体里，更安全

### app.put() — 处理 PUT 请求（更新）

```javascript
app.put('/api/products/:id', (req, res) => {
    // 更新某个商品
    res.json({ message: '更新成功' })
})
```

### app.delete() — 处理 DELETE 请求（删除）

```javascript
app.delete('/api/products/:id', (req, res) => {
    // 删除某个商品
    res.json({ message: '删除成功' })
})
```

---

## 第六步：路由参数的获取

### req.params — 获取路径参数

```javascript
app.get('/user/:id', (req, res) => {
    console.log(req.params.id)  // 访问 /user/123，这里拿到 "123"
    res.send('用户ID是：' + req.params.id)
})
```

| 部分 | 说明 |
|------|------|
| `:id` | 路径占位符，`:` 后面是参数名 |
| `req.params.id` | 取到这个参数的值 |

**白话：** URL 里有个位置是动态的，`/user/1` 和 `/user/2` 走同一个路由，但参数不一样。

### req.query — 获取查询参数

```javascript
app.get('/search', (req, res) => {
    console.log(req.query.keyword)  // 访问 /search?keyword=手机，拿到 "手机"
    res.send('搜索关键词：' + req.query.keyword)
})
```

**白话：** URL 后面带 `?` 的参数，`?` 后面的是查询参数，用 `req.query` 获取。

### req.body — 获取请求体数据

```javascript
app.post('/api', (req, res) => {
    console.log(req.body.username)   // 拿到提交的用户名
    console.log(req.body.password)   // 拿到提交的密码
})
```

**白话：** 表单提交或者 API 传过来的 JSON 数据，存在 `req.body` 里。前提是已经注册了解析中间件（`express.json()` 或 `express.urlencoded()`）。

---

## 第七步：响应的几种方式

### res.send() — 发送文本

```javascript
res.send('Hello World')        // 发送纯文本
res.send({ name: '张三' })     // 发送 JSON（自动设置 Content-Type）
```

### res.json() — 发送 JSON

```javascript
res.json({
    code: 200,
    message: '操作成功',
    data: { name: '张三' }
})
```

**白话：** 专门用来返回 JSON 格式的数据，会自动设置响应头 `Content-Type: application/json`。

### res.render() — 渲染模板

```javascript
res.render('admin/login/login', {
    title: '登录页面',
    message: '请输入账号密码'
})
```

| 参数 | 说明 |
|------|------|
| `'admin/login/login'` | 模板文件路径（相对于 views 目录，可省略 `.ejs` 或 `.html`） |
| `{ title, message }` | 传给模板的数据 |

**白话：** 不是返回纯文本，而是返回一个 HTML 页面，页面里可以插入变量。

### res.status() — 设置状态码

```javascript
res.status(404).json({ message: '页面不存在' })
res.status(500).json({ message: '服务器错误' })
res.status(200).send('成功')
```

**常用状态码：**

| 状态码 | 含义 | 什么时候用 |
|--------|------|-----------|
| 200 | 成功 | 正常响应 |
| 201 | 已创建 | 创建成功（POST） |
| 400 | 请求错误 | 参数不对 |
| 401 | 未授权 | 没登录 |
| 403 | 禁止访问 | 权限不够 |
| 404 | 找不到 | URL 不存在 |
| 500 | 服务器错误 | 代码出错了 |

---

## 第八步：Router 模块化路由（项目实战）

当路由越来越多的时候，全部写在 `app.js` 里太乱了。Express 提供了 `express.Router()` 来拆分路由。

### 创建子路由

```javascript
const express = require('express')
const router = express.Router()  // 创建一个子路由器

router.get('/', (req, res) => {
    res.send('导航列表')
})

router.get('/add', (req, res) => {
    res.send('增加导航')
})

module.exports = router  // 导出
```

**白话：** 子路由器就是一个小型的 app，可以有自己的路由，最后导出给主程序使用。

### 挂载子路由

```javascript
// admin.js 主路由文件
const main = require('./admin/main')
const login = require('./admin/login')
const user = require('./admin/user')
const nav = require('./admin/nav')
const manager = require('./admin/manager')

const router = express.Router()

router.use('/', main)       // 挂载 main 路由到 /
router.use('/user', user)   // 挂载 user 路由到 /user
router.use('/login', login) // 挂载 login 路由到 /login
router.use('/nav', nav)     // 挂载 nav 路由到 /nav
router.use('/manager', manager)

module.exports = router
```

**白话：** `router.use('/前缀', 子路由)` 就是把子路由挂到主路由上，带上前缀。

**请求路径的对应关系：**

| 子路由文件 | 子路由定义 | 完整 URL |
|-----------|-----------|----------|
| admin/login.js | `router.get('/', ...)` | `/admin/login` |
| admin/login.js | `router.post('/doLogin', ...)` | `/admin/login/doLogin` |
| admin/user.js | `router.get('/add', ...)` | `/admin/user/add` |
| admin/nav.js | `router.post('/doAdd', ...)` | `/admin/nav/doAdd` |

---

## 第九步：中间件的完整使用

### 自定义中间件

```javascript
// 全局中间件（所有请求都经过）
app.use((req, res, next) => {
    console.log('请求来了：' + req.method + ' ' + req.url)
    next()  // 必须调用，否则请求会卡在这里
})
```

**白话：** `next()` 是中间件的"放行键"，调用后请求才会进入下一个中间件或路由。不调用 next()，请求就会停在当前中间件，页面永远加载不出来。

### 路由级中间件

```javascript
// 只对特定路由生效
router.get('/admin', (req, res, next) => {
    if (req.session.user) {
        next()  // 已登录，放行
    } else {
        res.status(401).json({ message: '请先登录' })
    }
}, (req, res) => {
    // 这个路由函数只有登录了才会执行
    res.send('后台首页')
})
```

### 错误处理中间件

```javascript
// 错误处理中间件必须有 4 个参数！
app.use((err, req, res, next) => {
    console.error('错误信息：', err)
    res.status(500).json({ message: '服务器出错了' })
})
```

**白话：** 错误处理中间件放在所有路由后面，用来捕获整个应用的错误。记住：必须有 `err` 参数，而且必须是 4 个参数。

---

## 第十步：异步路由的错误处理

在异步函数中，如果直接 `await` 出错，Express 捕获不到。项目里用了一个 `wrap` 工具函数：

```javascript
const wrap = (fn) => (req, res, next) =>
    Promise.resolve(fn(req, res, next)).catch(next)

// 使用
router.get('/stats', wrap(async (req, res) => {
    const total = await Product.countDocuments()
    res.json({ total })
}))
```

**白话：** `wrap` 就像一个"保护罩"，把异步函数包起来。如果里面出错，自动把错误传给错误处理中间件，不用每个函数都写 try-catch。

---

## 第十一步：启动服务

```javascript
const PORT = 3000

app.listen(PORT, () => {
    console.log('服务启动成功，访问 http://localhost:3000')
})
```

**白话：** `app.listen()` 让服务在指定端口上运行，回调函数在服务启动成功后执行。

---

## Express 方法速查表

| 方法 | 作用 | 示例 |
|------|------|------|
| `app.get(path, fn)` | 处理 GET 请求 | `app.get('/', (req, res) => {})` |
| `app.post(path, fn)` | 处理 POST 请求 | `app.post('/login', (req, res) => {})` |
| `app.put(path, fn)` | 处理 PUT 请求 | `app.put('/user/:id', (req, res) => {})` |
| `app.delete(path, fn)` | 处理 DELETE 请求 | `app.delete('/user/:id', (req, res) => {})` |
| `app.use(fn)` | 注册中间件 | `app.use(express.json())` |
| `app.set(key, val)` | 设置应用参数 | `app.set('view engine', 'ejs')` |
| `app.listen(port, cb)` | 启动服务 | `app.listen(3000, () => {})` |
| `app.all(path, fn)` | 处理所有 HTTP 方法 | `app.all('/admin', needLogin)` |

| 对象 | 属性/方法 | 作用 |
|------|----------|------|
| `req` | `req.params` | 路径参数 `/user/:id` |
| `req` | `req.query` | 查询参数 `?keyword=xxx` |
| `req` | `req.body` | 请求体数据（需中间件解析） |
| `req` | `req.session` | Session 数据（登录状态） |
| `res` | `res.send(data)` | 发送响应 |
| `res` | `res.json(data)` | 发送 JSON |
| `res` | `res.render(view, data)` | 渲染模板 |
| `res` | `res.status(code)` | 设置状态码 |
| `res` | `res.type(type)` | 设置响应头 Content-Type |
| `res` | `res.redirect(url)` | 重定向到另一个 URL |

| 模块 | 作用 |
|------|------|
| `express.Router()` | 创建子路由 |
| `express.json()` | 解析 JSON |
| `express.urlencoded()` | 解析表单 |
| `express.static(path)` | 静态文件服务 |

---

> **考试重点：**
> 1. `app.use()` 注册中间件，`next()` 放行
> 2. `req.params`（路径参数）、`req.query`（查询参数）、`req.body`（请求体）
> 3. `res.send()`、`res.json()`、`res.render()` 三种响应方式
> 4. `express.Router()` 模块化路由 + `router.use()` 挂载
> 5. 错误处理中间件必须有 4 个参数
> 6. `app.listen()` 启动服务
