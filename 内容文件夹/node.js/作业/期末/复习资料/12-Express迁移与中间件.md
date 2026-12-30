# 12-Express 迁移与中间件

> 这份笔记打包 2026-12-30 一天的学习：从手写完的原生 `node:http`（阶段 1–7），迁移到 Express（阶段 8）。
> 按当天学习顺序写，重点不是背 API，而是**把你手写过的每一行，对上 Express 替你包了哪一层**。
> 配套代码：`开始手动实操/使用http模块连接/路由练习/第二次学习路由/阶段八/阶段八-代码.mjs`。

---

## 一、先定路线：为什么先 Express，再接数据库

手写完阶段 7 后，摆在面前两条路：用原生 `http` 直接连 MongoDB，或者先学 Express。选了后者：

| 理由 | 说明 |
|---|---|
| 对齐考试 | 学校考的是 Express + Mongoose（复习资料 01/02/04/08 都是这套），原生 `http` 是练底层的 |
| 不重复造轮子 | 连接池、请求体分块收齐、JSON 序列化、错误兜底，Express + Mongoose 已包好 |
| 底层已经会了 | 手写过 `writeHead`、`return`、`data`/`end`、302 两步，看 Express 是一眼拆穿，不是背 API |

一句话：**底层自己盖过一遍，现在上框架收考试的分、顺便把「表单 + 表格操控数据库」跑起来。**

---

## 二、装包与导入（阶段 8 第一次用第三方包）

在 `阶段八/` 目录开终端：

```bash
npm init -y
npm install express
```

本机全局装过三个包管理器，选一个从头用到尾，别混用锁文件：

| 命令 | 版本 | 安装写法 |
|---|---|---|
| `npm` | 10.9.9（Node 自带） | `npm install express` |
| `cnpm` | 9.4.0（已配 npmmirror 国内镜像） | `cnpm install express` |
| `yarn` | 1.22.22（全局装过） | `yarn add express` |

继续写 `.mjs`，`import express from 'express'` 即可，**不需要**给 `package.json` 加 `"type": "module"`（`.mjs` 天然是 ESM）。别在 `.mjs` 里混 `require`。

---

## 三、最关键的心智转弯：启动注册 vs 请求判断

这是当天绕得最久、也最值钱的一层：

| | 原生 `node:http`（阶段 1–7） | Express（阶段 8） |
|---|---|---|
| 什么时候决定「谁处理」 | **每次请求进来**，在一个大回调里查表 + `if` 判断 | **服务器启动时**，用 `app.get()` / `app.post()` 先把规矩登记好 |
| 请求来了做什么 | 查表、判断方法、拼路径、写响应头、`return` | 拿 `req.method + req.url` 直接对号入座，执行对应函数 |

**一条路由 = 方法 + 路径 + 处理函数**，三件套：

```js
app.get('/about', (req, res) => { ... })    // 注册一条 GET 路由
app.post('/api/post', (req, res) => { ... }) // 注册一条 POST 路由
```

Express 内部维护一张路由表，每注册一次就往里加一行；请求进来时从上往下找**第一个匹配**的。所以「现在没有判断了」不是它聪明，是**判断前移到了注册阶段**。

同一个路径可以注册不同方法的两条路由，互不干扰：`app.get('/api/post', ...)` 和 `app.post('/api/post', ...)` 各走各的（当天用浏览器 GET 和 curl POST 实测过，结果不同）。

---

## 四、逐条对照迁移表（核心）

| 手写 `node:http` | Express | 省掉了什么 |
|---|---|---|
| `http.createServer()` + `server.listen(8003)` | `express()` + `app.listen(8004)` | 少了 `server.on('request', ...)` 外壳 |
| `if (method === 'GET')` + `Routing` 表 | `app.get('/路径', handler)` | 方法判断 + 查表 |
| `route_judge` 302 + `Location` + `end()` + `return` | `res.redirect('/about')` | 状态码、Location、end、return |
| `Routing[url]` + `setHtmlFile` + `writeHead(200, text/html)` | `res.sendFile(绝对路径)` | 读文件、Content-Type、状态码 |
| `API[url]` + `readFile` + `writeHead(200, application/json)` | `res.json(obj)` 或 `res.sendFile(json路径)` | 序列化、Content-Type |
| `req.on('data')` + `req.on('end')` + `body += chunk` + `URLSearchParams`/`JSON.parse` | `app.use(express.urlencoded())` / `express.json()` → 直接读 `req.body` | 分块收齐、拼字符串、解析 |
| `if (!Routing[url]) { 404; return }` | 末尾 `app.use((req, res) => res.status(404).send(...))` | 每张表各自的 404 判断 |
| `try/catch` + `writeHead(500)` | 末尾 4 参数错误中间件 | 每个路由各自的 try/catch |

---

## 五、响应方法全家桶

| 方法 | 默认状态码 | 默认 `Content-Type` | 用途 |
|---|---|---|---|
| `res.send('文本')` | **200** | `text/html; charset=utf-8` | 发文本/HTML |
| `res.json(obj)` | **200** | `application/json; charset=utf-8` | 发 JS 对象（内部 `JSON.stringify`） |
| `res.sendFile(绝对路径)` | **200** | 按扩展名自动匹配 | 发磁盘文件 |
| `res.redirect('/about')` | **302** | 带 `Location` 头 | 让浏览器去请求新地址 |
| `res.status(404).send('...')` | 404 | 按内容推断 | 显式改状态码 |

**没有「200 方法」**：200 是默认值，`res.status()` 只在「不是 200」时才需要写。`res.sendStatus(200)` 回的是状态文字 `"OK"` 当响应体，别和 `res.send()` 混。

**发静态文件 `sendFile()` 就够了**，它不解析内容、只看后缀贴标签：

```
.html → text/html; charset=utf-8     .css → text/css; charset=utf-8
.json → application/json; charset=utf-8   .txt → text/plain; charset=utf-8
.zip  → application/zip              .rar → application/vnd.rar
.7z   → application/x-7z-compressed  不认识 → application/octet-stream（触发下载，不报错）
```

文本类自动带 `charset=utf-8`；二进制类（图片、压缩包）不带。自定义后缀想指定类型：`res.type('application/x-xxx')` 后再 `sendFile`，或 `mime.define()` 全项目扩展，或 `res.download(路径, 文件名)` 强制下载。

两个硬性要求：

1. `sendFile()` 必须给**绝对路径**（`path.join(ROOT_directory, ...)` 正好是）；
2. **`res.redirect()` 给的是 URL 地址，不是磁盘路径**——不能 `path.join`！当天踩过：`res.redirect(path.join('/about'))` 在 Windows 上 `Location` 变成 `\about`。

---

## 六、表驱动注册（当天采用的风格）

虽然 `app.get()` 本身就是表的一行，但你习惯「三张表集中管理」，用 `Object.entries` 循环注册，完全没问题：

```js
for (const [route, fileName] of Object.entries(Router_table)) {
    app.get(route, (req, res) => res.sendFile(path.join(Rounting_directory, fileName)))
}
for (const [from, to] of Object.entries(Jump_table)) {
    app.get(from, (req, res) => res.redirect(to))     // ← 直接传地址
}
```

`Object.entries(obj)` 把对象变成 `[[键, 值], ...]` 二维数组，左边 `[route, fileName]` 是**数组解构**（按位置取）；`for (const ... of ...)` 每次迭代的 `const` 是独立块级绑定，回调里引用不会串台（阶段四学的块级作用域）。

判断标准：**少量路由直接写 `app.get()` 更清楚；路由多、或想集中管理，表 + 循环更顺**。不必再额外包一个「注册函数」，那是多一层间接。

---

## 七、POST 与 `req.body`

注册解析中间件（**一次，放在所有路由之前**）：

```js
app.use(express.urlencoded())   // <form method="post"> 的 application/x-www-form-urlencoded
app.use(express.json())         // fetch 的 application/json
app.use(express.text())         // text/plain 纯文本
```

然后 POST 路由里直接读 `req.body`：

```js
app.post('/api/post', (req, res) => {
    console.log(req.body)       // { name: '新华字典', price: '20' }
    res.redirect('/')
})
```

**`req.body` 是 `undefined` 的排查**：三个中间件按 `Content-Type` 决定要不要解析，都不匹配就跳过。实测：

| 发送方式 | `Content-Type` | `req.body` |
|---|---|---|
| curl `-d "name=新华字典"` | 默认 `application/x-www-form-urlencoded` | `{ name: '新华字典' }` |
| fetch + `JSON.stringify` | `application/json` | `{ name: '新华字典' }` |
| curl `-d "你好这是post请求"` 纯文本 | 无 / `text/plain` | `undefined`（没挂 `express.text()` 时） |

另外：**忘了注册中间件**，`req.body` 也是 `undefined` 且请求体没人读，POST 会挂死。

---

## 八、中间件：整个阶段 8 最绕也最值钱的部分

### 8.1 三层作用范围

| 层级 | 写法 | 作用范围 | 要不要 `Router()` |
|---|---|---|---|
| 应用级 | `app.use(fn)` | 所有请求 | ❌ |
| 单条路由专用 | `app.get('/x', mw, handler)` | 只 `/x` 这一条 | ❌（mw 是函数，不是名字） |
| 模块级 | `const r = express.Router()` → `r.use(...)` → `app.use('/前缀', r)` | 该前缀下整组路由 | ✅ |

`express.Router()` 是工厂函数，返回 **Router 实例**（不是字面量）；`router.use()` 是给这个实例下的**整组路由**加技能；最后 `app.use('/users', router)` 把实例挂进主应用。**逻辑写在函数体里，`use()` 只负责登记「什么时候过这道关」，调用由 Express 自动完成。**

### 8.2 匹配条件与执行规则

| 注册方式 | 匹配条件 |
|---|---|
| `app.use(fn)` | 所有方法、所有路径都匹配 |
| `app.use('/users', fn)` | 所有方法，路径以 `/users` 开头 |
| `app.get('/about', fn)` | 只 GET 且路径正好 `/about` |
| `app.post('/api/post', fn)` | 只 POST 且路径正好 `/api/post` |

**`use` = 宽匹配，`get/post` = 窄匹配；匹配到就执行传进去的函数。** 流水线从上往下找第一个匹配的。

### 8.3 `next()` 与 `return` 不是一回事

| 中间件写法 | 当前函数 | 整条请求 |
|---|---|---|
| 调 `next()` | 结束 | ✅ **放行**，继续往下走 |
| 写了 `res.send()` 不调 `next()` | 结束 | 🛑 **正常结束**（拦下） |
| 既不回响应也不 `next()` | 结束 | ⏸ **挂死**，浏览器一直转圈 |

- `next()` ≈ 「放行，交给下一棒」，**不是 `return`**；`return` 只退出当前函数，不推动流水线。
- 常见 `return res.status(401).send('未登录')` 里的 `return`，只是防止继续往下执行到 `next()`；真正拦下靠的是「回了响应 + 没调 `next()`」。
- **终点型中间件（404 兜底、错误中间件）不写 `next()`；放行型（日志、鉴权通过、解析）必须写 `next()`**。官方的 `express.json()` 等内部已经替你调了 `next()`，所以自己没写过 ≠ 不需要。

### 8.4 `next()` 传参

正式用法只有三种：

| 调用 | 效果 |
|---|---|
| `next()` | 正常放行 |
| `next(err)` | 跳过普通流程，直接进入末尾 4 参数错误中间件 |
| `next('route')` | 跳过当前路由余下的 handler，去试下一个匹配同路径的路由 |

不能传函数名或路径来「指定跳转」；想让浏览器去别处用 `res.redirect()`。

---

## 九、兜底三件套（顺序不能乱）

流水线末尾长这样：

```js
// ① 405：路径登记过，但方法不对（Express 不会自动回 405，默认落到 404）
app.use((req, res, next) => {
    const known = Router_table[req.url] || Jump_table[req.url] || API_table[req.url]
    if (known) {
        return res.status(405).set('Allow', 'GET, POST').send('405 Method Not Allowed')
    }
    next()                                  // 路径没登记，放行给 404
})

// ② 404：没匹配到任何路由（3 个参数 = 普通中间件）
app.use((req, res) => {
    res.status(404).send('404 Not Found')
})

// ③ 500 / 文件丢失：sendFile 报错或 next(err)（4 个参数 = 错误中间件）
app.use((err, req, res, next) => {
    console.log('错误原因：', err.path)
    res.status(err.status || 500).send('服务器出错！！！')
})
```

**参数个数决定身份**：Express 看回调的形参数量，3 个 `(req, res, next)` 是普通中间件，**4 个 `(err, req, res, next)` 才是错误中间件**（哪怕 `next` 用不上也得占位置）。当天把 4 个写成 3 个，结果 `sendFile` 找不到文件时 Express 找不到错误处理器，吐了默认 HTML 错误源码，而不是自己写的提示。

错误来源：`sendFile` 找不到文件自动 `next(err)`（`err.status` 为 404，文件系统错误没有 `statusMessage`）；自己写 `try/catch` 时 `catch (e) { next(e) }`。

**405 的 `Allow` 响应头是必带的**，只回 405 不完整。

---

## 十、当天踩坑清单（按发生顺序）

| # | 现象 | 根因 | 修法 |
|---|---|---|---|
| 1 | `PathError: Missing parameter name at index 1: *` | Express **5.3.0** 换了 `path-to-regexp` v8，老写法 `app.all('*')` 不合法 | 用 `app.use((req,res)=>...)` 或 `app.all('*splat', ...)` |
| 2 | `GET /go-about` 的 `Location: \about` | `res.redirect(path.join(address))` 把 URL 当磁盘路径拼 | 直接 `res.redirect(address)` |
| 3 | `GET /notexist` 显示 Express 默认 Error HTML | 只写了 4 参数错误中间件，没有 3 参数 404 兜底 | 两个兜底分开写 |
| 4 | 4 参数错误中间件不生效 | 少写 `next`，变成 3 参数普通中间件 | 补满 4 个形参 |
| 5 | `req.body` 是 `undefined` | 请求没带匹配的 `Content-Type`，或没注册对应解析中间件 | 按格式挂 `urlencoded` / `json` / `text` |
| 6 | `body` 拼出 `undefined你好...` | `let body` 没初始化 | `let body = ''` |
| 7 | `app.all('*')` 想「失败回主页」 | 302 不能同时 `res.send()`；成功/失败都回主页混淆了语义 | 成功才 302，失败 400 + 提示，未知 404 |

---

## 十一、当前状态与下一步

`阶段八-代码.mjs` 已实现：三张表 + 三个 `for` 循环注册、`res.sendFile` 发页面与 API 文件、`res.redirect` 跳转、`express.urlencoded/json/text` 解析 `req.body`、404 与错误中间件兜底。还剩两处小尾巴：`res.redirect(path.join(address))` 去掉 `path.join`、循环里的三个 `app.use` 提到所有路由之前只写一次。

**下一步**：把静态的 `packdocut.json` 换成 Mongoose 的 `Model.find()` / `create()`，四条接口闭环——

```
GET    /              → 表单 + 表格页面
GET    /api/items     → 从 MongoDB 读列表回 JSON
POST   /api/items     → 收表单写库，成功后 302 回首页
DELETE /api/items/:id → 删一条
```

前面手写的七个阶段 + Express 迁移，到这里 HTTP 这条线就完整了。
