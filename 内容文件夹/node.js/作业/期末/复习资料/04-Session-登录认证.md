# Session 登录认证 — 全解

> 基于本项目（express_cms + simple-shop-admin）逐行拆解，所有方法和属性都写清楚了。

---

## 第一步：为什么需要 Session？

**白话：** HTTP 协议是"无状态"的，每次请求都是独立的，服务器不知道你是谁。Session 就是用来"记住"用户的登录状态。

**类比：**
- 没有 Session = 每次进门都要重新报身份证
- 有 Session = 进门时拿一个手环，之后只要出示手环就知道你是谁

---

## 第二步：引入 Session

```javascript
const session = require('express-session')
```

**这是啥意思？**  
`express-session` 是 Express 的 Session 中间件，用来管理用户的登录状态。

---

## 第三步：配置 Session

### app.use(session()) — 注册 Session 中间件

**simple-shop-admin 中的配置：**

```javascript
const session = require('express-session')
const crypto = require('crypto')

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(24).toString('hex')

app.use(session({
    name: 'shop.sid',                    // Cookie 名称
    secret: SESSION_SECRET,              // 签名密钥（必须）
    resave: false,                       // 不强制保存未修改的 session
    saveUninitialized: false,            // 不保存未初始化的 session
    cookie: { maxAge: 1000 * 60 * 60 * 8 }  // Cookie 有效期 8 小时
}))
```

**express_cms 中的配置（需要看 app.js，但原理一样）：**

```javascript
const session = require('express-session')

app.use(session({
    secret: 'keyboard cat',     // 签名密钥
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 * 24 }  // 24 小时
}))
```

| 配置项 | 作用 | 默认值 | 建议值 |
|--------|------|--------|--------|
| `name` | Cookie 的名称 | `'connect.sid'` | 自定义，如 `'shop.sid'` |
| `secret` | **必填**，签名密钥，用来加密 session ID | — | 随机字符串，项目里用 `crypto.randomBytes(24).toString('hex')` 生成 |
| `resave` | 是否每次请求都保存 session，即使没修改 | `true` | `false`（提高性能） |
| `saveUninitialized` | 是否保存未初始化的 session（刚访问还没登录的） | `true` | `false`（节省内存） |
| `cookie.maxAge` | Cookie 的有效期（毫秒） | — | `1000 * 60 * 60 * 8` = 8 小时 |

**白话：**
- `secret` 就像一把锁，用来加密 session ID，防止别人伪造
- `resave: false` 表示如果 session 没变化，就不要重新保存到数据库（提高性能）
- `saveUninitialized: false` 表示用户刚来还没登录的时候，不要创建 session（节省内存）
- `cookie.maxAge` 是 Cookie 的有效期，过了这个时间 Cookie 就失效了

---

## 第四步：Session 的工作原理

**白话：** Session 的工作流程：

1. **用户登录** → 服务器把用户信息存到 session 里 → 返回一个 Cookie（里面是 session ID）
2. **用户下次请求** → 浏览器自动带上 Cookie → 服务器根据 session ID 找到对应的 session → 拿到用户信息
3. **用户登出** → 服务器销毁 session → Cookie 失效

**流程图：**

```
登录请求（POST /login）
    ↓
服务器验证账号密码
    ↓
验证成功，把用户信息存入 session
    req.session.user = { username: 'admin' }
    ↓
服务器返回 Cookie（set-cookie 响应头）
    Cookie: shop.sid=s%3Axxx.yyy
    ↓
浏览器下次请求自动带上这个 Cookie
    ↓
服务器从 Cookie 中取出 session ID
    ↓
从 session 存储中取出对应的 session 数据
    ↓
req.session.user = { username: 'admin' }
    ↓
用户已登录，允许访问后台
```

---

## 第五步：Session 的基本操作

### 读取 Session

```javascript
// 在路由中读取
router.get('/me', (req, res) => {
    if (req.session.user) {
        res.json({ username: req.session.user.username })
    } else {
        res.status(401).json({ message: '未登录' })
    }
})
```

**白话：** 通过 `req.session` 可以读取 session 中的数据。

| 属性 | 说明 |
|------|------|
| `req.session` | Session 对象，所有 session 数据都存在这里 |
| `req.session.user` | 我们自定义的 user 字段，存储用户信息 |
| `req.session.captcha` | 本项目中存储验证码 |

### 写入 Session

```javascript
// 登录时写入
req.session.user = { username: 'admin' }
req.session.captcha = captcha.text  // 存储验证码

// 保存（通常不需要手动调用，会自动保存）
req.session.save()
```

**白话：** 往 `req.session` 上挂属性，就是往 session 里存数据。

### 删除 Session

```javascript
// 登出时销毁
router.post('/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            res.status(500).json({ message: '登出失败' })
            return
        }
        res.json({ ok: true })
    })
})
```

| 方法 | 作用 | 说明 |
|------|------|------|
| `req.session.destroy(callback)` | 销毁整个 session | 删除 session 数据，Cookie 失效 |
| `req.session.reset()` | 重置 session | 重新生成 session ID，保留数据 |
| `req.session.regenerate(callback)` | 重新生成 session | 生成新的 session ID，清空数据 |

**白话：** `destroy()` 就是彻底删除 session，用户下次访问需要重新登录。

---

## 第六步：登录流程（express_cms）

### 1. 生成验证码

```javascript
const svgCaptcha = require('svg-captcha')

router.get('/verify', (req, res) => {
    var captcha = svgCaptcha.create()       // 生成验证码
    req.session.captcha = captcha.text      // 存到 session
    res.type('svg')                          // 设置响应类型
    res.status(200).send(captcha.data)       // 返回 SVG 图片
})
```

| 属性/方法 | 说明 |
|-----------|------|
| `svgCaptcha.create()` | 生成验证码，返回 `{ text, data }` |
| `captcha.text` | 验证码的文本内容（用户输入的内容） |
| `captcha.data` | SVG 格式的验证码图片 |
| `res.type('svg')` | 设置响应头 `Content-Type: image/svg+xml` |

**白话：** 访问 `/admin/login/verify` 时，服务器生成一个验证码，把验证码的文本存到 session 里（这样服务器才知道正确答案），然后返回 SVG 图片给用户看。

### 2. 登录表单（login.html）

```html
<form action="/admin/login/doLogin" method="post" id="myform">
    <input type="text" name="username" id="username">
    <input type="password" name="password" id="password">
    <input type="text" name="verify" id="verify">
    <img id="verify_img" src="/admin/login/verify"
         onclick="javascript:this.src='/admin/login/verify?mt='+Math.random()">
    <input type="submit" name="dosubmit" value="登录">
</form>
```

**白话：**
- 表单提交到 `/admin/login/doLogin`，方法是 POST
- 验证码图片的 `src` 是 `/admin/login/verify`，每次请求会生成新验证码
- `onclick` 事件：点击图片时刷新验证码（加 `Math.random()` 防止缓存）

### 3. 登录验证（doLogin）

```javascript
router.post('/doLogin', (req, res) => {
    let verify = req.body.verify

    // 1. 判断验证码是否正确（忽略大小写）
    if (verify.toLowerCase() !== req.session.captcha.toLowerCase()) {
        res.render('admin/public/error.html', {
            redirectUrl: '/admin/login',
            message: '图形验证码输入错误'
        })
        return
    }

    // 2. 验证用户名密码（这里应该查数据库）
    // ...

    // 3. 验证成功，跳转到后台首页
    res.render('admin/public/success.html', {
        redirectUrl: '/admin',
        message: '登录成功'
    })
})
```

**白话：**
1. 拿到用户输入的验证码 `req.body.verify`
2. 和 session 里存的验证码 `req.session.captcha` 比较（忽略大小写）
3. 验证码不对，显示错误页面，3 秒后跳回登录页
4. 验证码对了，验证用户名密码，成功后跳转到后台首页

---

## 第七步：登录流程（simple-shop-admin）

### 1. 登录接口

```javascript
const ADMIN_USER = 'admin'
const ADMIN_PASS = '123456'

authRouter.post('/login', (req, res) => {
    const { username, password } = req.body || {}

    if (username === ADMIN_USER && password === ADMIN_PASS) {
        req.session.user = { username: ADMIN_USER }  // 把用户信息存入 session
        return res.json({ username: ADMIN_USER })
    }
    return res.status(401).json({ message: '账号或密码错误' })
})
```

**白话：** 收到登录请求，验证用户名密码是否正确。正确就把用户信息存入 `req.session.user`，返回登录成功。

### 2. 登出接口

```javascript
authRouter.post('/logout', (req, res) => {
    req.session.destroy(() => res.json({ ok: true }))
})
```

**白话：** 销毁 session，用户下次访问需要重新登录。

### 3. 获取当前用户

```javascript
authRouter.get('/me', (req, res) => {
    if (!req.session.user) return res.status(401).json({ message: '未登录' })
    return res.json({ username: req.session.user.username })
})
```

**白话：** 检查 session 里有没有用户信息，有就返回用户名，没有就返回 401 未授权。

### 4. 认证中间件

```javascript
function needLogin(req, res, next) {
    if (req.session.user) return next()
    return res.status(401).json({ message: '请先登录' })
}

// 使用：所有后台接口都需要先登录
adminRouter.use(needLogin)
```

**白话：** 这个中间件检查 session 里有没有用户信息，有就放行（`next()`），没有就返回 401。挂到 `adminRouter` 上后，所有以 `/api/admin` 开头的接口都需要先登录。

---

## 第八步：登录认证的完整流程

```
1. 用户打开登录页面 GET /admin/login
       ↓
2. 用户提交登录表单 POST /admin/login/doLogin
       ↓
3. 服务器验证验证码和账号密码
       ↓
4. 验证成功，把用户信息存入 session
       req.session.user = { username: 'admin' }
       ↓
5. 服务器返回登录成功页面（带 redirectUrl）
       ↓
6. 用户访问后台首页 GET /admin
       ↓
7. 服务器检查 req.session.user 是否存在
       ↓
8. 存在，允许访问；不存在，返回 401
```

---

## 第九步：Session 的存储

默认情况下，`express-session` 把 session 数据存在**内存**中。项目重启后 session 数据就丢了。

**常见的存储方式：**

| 存储方式 | 说明 | 适合场景 |
|----------|------|----------|
| 内存（默认） | 存在内存里，项目重启就丢了 | 开发测试 |
| MongoDB | 用 connect-mongo 存储到 MongoDB | 生产环境 |
| Redis | 用 connect-redis 存储到 Redis | 生产环境（推荐） |
| MySQL | 用 connect-session-knex 存储到 MySQL | 生产环境 |

**本项目中：** 用的是默认的内存存储，所以项目重启后登录状态会丢失。

---

## Session 方法速查表

| 配置项 | 作用 | 示例 |
|--------|------|------|
| `name` | Cookie 名称 | `'shop.sid'` |
| `secret` | 签名密钥（必填） | `'keyboard cat'` |
| `resave` | 是否强制保存未修改的 session | `false` |
| `saveUninitialized` | 是否保存未初始化的 session | `false` |
| `cookie.maxAge` | Cookie 有效期（毫秒） | `1000 * 60 * 60 * 8` |

| req.session 属性/方法 | 作用 | 示例 |
|----------------------|------|------|
| `req.session` | Session 对象 | `req.session.user = { username: 'admin' }` |
| `req.session.destroy(cb)` | 销毁 session | `req.session.destroy(() => res.json({ ok: true }))` |
| `req.session.reset()` | 重置 session | — |
| `req.session.regenerate(cb)` | 重新生成 session ID | — |
| `req.session.save(cb)` | 手动保存 session | — |

| svgCaptcha 方法/属性 | 作用 | 示例 |
|----------------------|------|------|
| `svgCaptcha.create()` | 生成验证码 | `{ text: 'aB3d', data: '<svg>...</svg>' }` |
| `captcha.text` | 验证码文本 | `'aB3d'` |
| `captcha.data` | SVG 图片数据 | `'<svg>...</svg>'` |

---

> **考试重点：**
> 1. `express-session` 配置项：`secret`、`resave`、`saveUninitialized`、`cookie.maxAge`
> 2. `req.session` 读写数据
> 3. `req.session.destroy()` 销毁 session
> 4. 登录中间件：检查 `req.session.user` 是否存在
> 5. SVG 验证码的生成和验证流程
> 6. Session 的工作原理（Cookie 机制）
