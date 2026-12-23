# CORS 跨域与中间件 — 全解

> 基于本项目（express_cms + simple-shop-admin）逐行拆解，所有方法和属性都写清楚了。

---

## 第一部分：CORS 跨域

### 什么是跨域？

**白话：** 浏览器有一个安全策略叫"同源策略"，限制不同域名/端口/协议之间的请求。

**什么是"同源"？**
- 协议相同（都是 http:// 或 https://）
- 域名相同（都是 www.example.com）
- 端口相同（都是 80 或 8080）

**只要有一个不同，就是跨域！**

| 当前页面 | 请求地址 | 是否跨域 | 原因 |
|----------|---------|---------|------|
| `http://localhost:3000` | `http://localhost:3000/api` | 否 | 同源 |
| `http://localhost:3000` | `http://localhost:8080/api` | 是 | 端口不同 |
| `http://localhost:3000` | `http://api.example.com/api` | 是 | 域名不同 |
| `http://localhost:3000` | `https://localhost:3000/api` | 是 | 协议不同 |

### 为什么需要 CORS？

**白话：** 前端项目（比如 Vue/React）跑在 `localhost:8080`，后端 API 跑在 `localhost:3000`，浏览器会阻止前端请求后端 API。CORS 就是解决这个问题的。

**CORS = Cross-Origin Resource Sharing（跨域资源共享）**

---

### 配置 CORS（simple-shop-admin 中使用）

```javascript
const cors = require('cors')

app.use(cors({
    origin: true,           // 允许所有来源
    credentials: true       // 允许携带 Cookie
}))
```

| 配置项 | 作用 | 示例 |
|--------|------|------|
| `origin` | 允许哪些来源跨域 | `true` = 允许所有，`'http://localhost:8080'` = 只允许特定域名 |
| `credentials` | 是否允许携带 Cookie | `true` = 允许（用于 Session 认证） |
| `methods` | 允许的 HTTP 方法 | `['GET', 'POST', 'PUT', 'DELETE']` |
| `allowedHeaders` | 允许的请求头 | `['Content-Type', 'Authorization']` |
| `exposedHeaders` | 允许前端读取的响应头 | `['Content-Length']` |
| `maxAge` | 预检请求缓存时间（秒） | `86400` = 24 小时 |

**白话：**
- `origin: true` 告诉浏览器："任何人都可以跨域请求我"
- `credentials: true` 告诉浏览器："跨域请求时可以携带 Cookie"（Session 认证需要）

---

### CORS 的工作原理

**简单请求（不需要预检）：**
```
浏览器 → GET /api/data（带 Origin 头）
服务器 → 返回响应，带上 Access-Control-Allow-Origin: *
浏览器 → 看到允许跨域，把数据交给前端
```

**复杂请求（需要预检，比如 POST 带 JSON）：**
```
1. 浏览器先发 OPTIONS 预检请求：
   浏览器 → OPTIONS /api/data
            Origin: http://localhost:8080
            Access-Control-Request-Method: POST

2. 服务器返回预检响应：
   服务器 → HTTP 200
            Access-Control-Allow-Origin: *
            Access-Control-Allow-Methods: POST, GET, OPTIONS
            Access-Control-Allow-Headers: Content-Type

3. 预检通过，浏览器发真实请求：
   浏览器 → POST /api/data
   服务器 → 返回真实数据
```

---

## 第二部分：中间件

### 什么是中间件？

**白话：** 中间件就是"请求进来时先做的事情"。所有请求都要经过中间件，中间件可以处理数据、检查权限、记录日志等。

**请求流程：**
```
用户请求 → 中间件1 → 中间件2 → 中间件3 → 路由 → 响应
```

---

### 中间件的类型

#### 1. 应用级中间件（全局中间件）

```javascript
// 所有请求都经过这个中间件
app.use((req, res, next) => {
    console.log('请求来了：' + req.method + ' ' + req.url)
    next()  // 放行，进入下一个中间件或路由
})
```

#### 2. 路由级中间件

```javascript
// 只对 /admin 路由生效
router.use('/admin', (req, res, next) => {
    if (req.session.user) {
        next()  // 已登录，放行
    } else {
        res.status(401).json({ message: '请先登录' })
    }
})
```

#### 3. 错误处理中间件

```javascript
// 必须有 4 个参数！
app.use((err, req, res, next) => {
    console.error('错误：', err)
    res.status(500).json({ message: '服务器出错了' })
})
```

**注意：** 错误处理中间件必须有 4 个参数 `(err, req, res, next)`，而且必须放在所有路由后面。

#### 4. 内置中间件

| 中间件 | 作用 | 示例 |
|--------|------|------|
| `express.json()` | 解析 JSON 请求体 | `app.use(express.json())` |
| `express.urlencoded()` | 解析表单数据 | `app.use(express.urlencoded())` |
| `express.static()` | 提供静态文件 | `app.use(express.static('./public'))` |
| `cors()` | 处理跨域 | `app.use(cors())` |
| `session()` | 管理 Session | `app.use(session({...}))` |
| `multer()` | 处理文件上传 | `router.post('/upload', upload.single('pic'), ...)` |

#### 5. 第三方中间件

| 中间件 | 作用 | 示例 |
|--------|------|------|
| `morgan()` | 日志记录 | `app.use(morgan('dev'))` |
| `body-parser` | 解析请求体（旧版） | `app.use(bodyParser.json())` |
| `helmet()` | 安全头 | `app.use(helmet())` |

---

### 中间件的执行顺序

```javascript
// 1. 先注册的先执行
app.use(express.json())           // 解析 JSON
app.use(cors())                    // 处理跨域
app.use(session({...}))            // Session
app.use(express.static('./public')) // 静态文件

// 2. 路由
app.get('/', (req, res) => { ... })
app.post('/login', (req, res) => { ... })

// 3. 错误处理（必须最后）
app.use((err, req, res, next) => { ... })
```

**白话：** 中间件按注册顺序执行，先注册先执行。错误处理中间件必须放在所有路由后面。

---

### next() 的作用

```javascript
app.use((req, res, next) => {
    console.log('请求来了')
    next()  // 放行，进入下一个中间件
})
```

**白话：** `next()` 就是"放行键"，调用后请求才会进入下一个中间件。不调用 next()，请求就停在这里，页面永远加载不出来。

**不调用 next() 的情况：**
```javascript
app.use((req, res, next) => {
    if (req.session.user) {
        next()  // 已登录，放行
    } else {
        res.status(401).json({ message: '请先登录' })
        // 不调用 next()，请求在这里结束
    }
})
```

---

### wrap 工具函数（异步错误处理）

**simple-shop-admin server.js 中的写法：**

```javascript
// 小工具：统一捕获 async 函数里的错误
const wrap = (fn) => (req, res, next) =>
    Promise.resolve(fn(req, res, next)).catch(next)

// 使用
adminRouter.get('/stats', wrap(async (req, res) => {
    const total = await Product.countDocuments()
    res.json({ total })
}))
```

**白话：** 异步函数（async/await）里如果出错，Express 捕获不到。`wrap` 就像一个"保护罩"，把异步函数包起来，里面出错自动传给错误处理中间件。

**原理：**
```javascript
// wrap 的作用就是把 async 函数包起来
// 如果 async 函数里出错，.catch(next) 会把错误传给错误处理中间件

const wrap = (fn) => (req, res, next) => {
    Promise.resolve(fn(req, res, next))  // 执行 async 函数
        .catch(next)                      // 出错时传给 next（错误处理中间件）
}
```

---

## 第三部分：项目中的中间件使用

### express_cms 的中间件（需要看 app.js）

虽然项目里没有直接给出 app.js，但从其他文件可以推断：

```javascript
const express = require('express')
const session = require('express-session')
const bodyParser = require('body-parser')  // 旧版 Express 用这个
const path = require('path')

const app = express()

// 解析 JSON 和表单数据
app.use(bodyParser.json())
app.use(bodyParser.urlencoded({ extended: true }))

// Session
app.use(session({
    secret: 'keyboard cat',
    resave: false,
    saveUninitialized: false
}))

// 静态文件
app.use(express.static(path.join(__dirname, 'static')))

// 设置模板引擎
app.set('view engine', 'ejs')
app.set('views', './views')

// 挂载路由
const admin = require('./routes/admin')
app.use('/admin', admin)

// 启动服务
app.listen(3000, () => {
    console.log('服务启动成功')
})
```

### simple-shop-admin 的中间件

```javascript
// 跨域
app.use(cors({ origin: true, credentials: true }))

// 解析 JSON
app.use(express.json())

// Session
app.use(session({
    name: 'shop.sid',
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 * 8 }
}))

// 静态文件
app.use(express.static(path.join(__dirname, 'public')))
```

---

## 中间件速查表

| 类型 | 方法 | 示例 |
|------|------|------|
| 应用级 | `app.use(fn)` | `app.use(express.json())` |
| 路由级 | `router.use(path, fn)` | `router.use('/admin', needLogin)` |
| 错误处理 | `app.use((err, req, res, next))` | `app.use((err, req, res, next) => {...})` |

| 内置中间件 | 作用 | 示例 |
|-----------|------|------|
| `express.json()` | 解析 JSON | `app.use(express.json())` |
| `express.urlencoded()` | 解析表单 | `app.use(express.urlencoded())` |
| `express.static(path)` | 静态文件 | `app.use(express.static('./public'))` |
| `cors(options)` | 跨域 | `app.use(cors({ origin: true }))` |
| `session(options)` | Session | `app.use(session({...}))` |

| 第三方中间件 | 作用 | 示例 |
|-------------|------|------|
| `multer(options)` | 文件上传 | `upload.single('pic')` |
| `morgan(format)` | 日志 | `app.use(morgan('dev'))` |
| `bodyParser.json()` | 解析 JSON（旧版） | `app.use(bodyParser.json())` |

---

> **考试重点：**
> 1. 跨域的原因和 CORS 的作用
> 2. `cors()` 配置项：`origin`、`credentials`
> 3. 中间件的类型：应用级、路由级、错误处理、内置、第三方
> 4. `next()` 的作用（放行）
> 5. 中间件的执行顺序
> 6. 错误处理中间件必须有 4 个参数
> 7. `wrap()` 工具函数（异步错误处理）
> 8. 预检请求（OPTIONS）
