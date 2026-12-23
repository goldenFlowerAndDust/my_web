# 09-前后端交互与HTTP核心

> 这份文档帮你搞懂：HTTP 是什么、前后端怎么通信、路由怎么工作、中间件是什么、请求/响应头/体是什么。

---

## 一、HTTP 是什么？（先搞懂这个，后面全通了）

### 1.1 白话解释

**HTTP（超文本传输协议）** 就是浏览器和服务器之间的"对话规则"。

想象你去餐厅吃饭：
- **你（浏览器）** 是顾客
- **服务员（HTTP）** 是传话的
- **厨房（服务器/Node.js）** 是干活的地方

流程：
1. 你告诉服务员"我要一份红烧肉" → **你发请求（Request）**
2. 服务员把订单交给厨房 → **HTTP 协议传递请求**
3. 厨房做菜、装盘 → **服务器处理请求**
4. 服务员端菜给你 → **服务器返回响应（Response）**
5. 你拿到菜，开始吃 → **浏览器渲染页面/数据**

### 1.2 HTTP 请求的结构

```
请求 = 请求行 + 请求头 + 请求体
```

**请求行（Request Line）** — 告诉服务器"我要干什么"：
```
GET /users HTTP/1.1
└── ─┘ ───┘ ──────┘
方法    路径    协议版本
```

- **方法（Method）**：要干什么操作
  - `GET` — 读取数据（查菜单）
  - `POST` — 提交数据（下单）
  - `PUT` — 修改数据（改订单）
  - `DELETE` — 删除数据（退单）

- **路径（Path/URL）**：访问哪里
  - `/` — 首页
  - `/users` — 用户列表
  - `/login` — 登录页

- **协议版本**：`HTTP/1.1` 或 `HTTP/2`（一般不用管）

**请求头（Request Headers）** — 附加信息：
```http
Content-Type: application/json     ← 我传的是什么格式
Authorization: Bearer token123     ← 我的身份证明
User-Agent: Mozilla/5.0            ← 我用的是什么浏览器
Cookie: session=abc123             ← 我的会话信息
```

**请求体（Request Body）** — 真正要传的数据（只有 POST/PUT 有）：
```json
{
  "username": "admin",
  "password": "123456"
}
```

### 1.3 HTTP 响应的结构

```
响应 = 响应行 + 响应头 + 响应体
```

**响应行（Status Line）** — 告诉你"结果怎么样"：
```http
HTTP/1.1 200 OK
└────┘ ─ ───┘
协议    状态码  状态描述
```

**常见状态码**（考试必考）：
| 状态码 | 含义 | 白话解释 |
|--------|------|---------|
| 200 | OK | 成功了 |
| 201 | Created | 新建成功 |
| 301 | Moved Permanently | 永久重定向（去新地址） |
| 302 | Found | 临时重定向（先去别的地方） |
| 400 | Bad Request | 请求写错了 |
| 401 | Unauthorized | 没登录/没权限 |
| 403 | Forbidden | 有账号但没权限 |
| 404 | Not Found | 找不到页面 |
| 500 | Internal Server Error | 服务器内部出错了 |

**响应头（Response Headers）** — 附加信息：
```http
Content-Type: text/html; charset=utf-8  ← 返回的是什么格式
Set-Cookie: session=xyz789              ← 给你发个 Cookie
Cache-Control: no-cache                 ← 不要缓存
```

**响应体（Response Body）** — 真正返回的内容：
```html
<!-- HTML 页面 -->
<!DOCTYPE html><html><body>你好</body></html>

<!-- JSON 数据 -->
{"code": 200, "message": "success", "data": [...]}

<!-- 纯文本 -->
Hello World
```

### 1.4 前后端交互的完整流程（重点！）

```
浏览器                          Node.js 服务器
  │                                │
  │  ① 用户访问 http://localhost:3000/users
  │  GET /users HTTP/1.1           │
  │  Host: localhost:3000          │
  │                                │
  │───────────────────────────────>│
  │                                │  ② Express 路由匹配：找到 /users 的路由
  │                                │  ③ 执行路由处理函数：
  │                                │     User.find() 查询数据库
  │                                │     res.json({ list: users })
  │                                │
  │  ④ 浏览器收到响应               │
  │  HTTP/1.1 200 OK              │
  │  Content-Type: application/json│
  │                                │
  │<───────────────────────────────│
  │  [{"id":1,"name":"张三"}]      │
  │                                │
  │  ⑤ 浏览器渲染数据              │
  │  显示用户列表                   │
```

**关键点**：
1. 浏览器**发请求**（Request）→ 服务器
2. 服务器**处理请求**，查询数据库或做其他操作
3. 服务器**返回响应**（Response）→ 浏览器
4. 浏览器**渲染结果**

**整个过程是"请求-响应"模式**：浏览器不能主动获取数据，必须等浏览器先发请求，服务器才返回。

---

## 二、路由（Routing）— 十字路口

### 2.1 白话解释

**路由**就是"根据 URL 路径，把请求分给对应的处理函数"。

想象一个十字路口：
```
              /home → 首页处理函数
  服务器 ─────┤
              │
              ├── /users → 用户列表处理函数
              │
              ├── /login → 登录处理函数
              │
              └── /api/data → API 数据处理函数
```

**核心思想**：同一个服务器，不同的 URL 路径，返回不同的内容。

### 2.2 项目中的实际路由

在你的 `express_cms` 项目中，路由是这样组织的：

```
routes/
├── index.js        ← 主路由，挂载子路由
├── admin.js        ← 后台管理路由
│   ├── login.js    ← 登录相关
│   ├── manager.js  ← 管理员管理
│   ├── nav.js      ← 导航管理
│   ├── user.js     ← 用户管理
│   └── main.js     ← 后台主页
└── api.js          ← 前端 API 接口
```

**文件：routes/index.js**
```javascript
const express = require('express');
const router = express.Router();          // 创建一个路由器

const admin = require('./admin');          // 引入后台路由模块
const api = require('./api');              // 引入 API 路由模块

// 挂载子路由：所有 /admin 开头的请求，交给 admin 路由处理
router.use('/admin', admin);
// 所有 /api 开头的请求，交给 api 路由处理
router.use('/api', api);

module.exports = router;
```

**文件：routes/admin.js**
```javascript
const express = require('express');
const router = express.Router();

const login = require('./admin/login');
const manager = require('./admin/manager');
const nav = require('./admin/nav');
const user = require('./admin/user');
const main = require('./admin/main');

// 挂载子路由
router.use('/login', login);      // /admin/login → login.js
router.use('/manager', manager);  // /admin/manager → manager.js
router.use('/nav', nav);          // /admin/nav → nav.js
router.use('/user', user);        // /admin/user → user.js
router.use('/', main);            // /admin → main.js

module.exports = router;
```

**文件：routes/admin/login.js**
```javascript
const express = require('express');
const router = express.Router();
const Manager = require('../../model/managerModel');
const md5 = require('../../model/tools');

// GET /admin/login — 显示登录页面
router.get('/login', (req, res) => {
  res.render('admin/login/login', { title: '登录' });
});

// POST /admin/login — 处理登录请求
router.post('/login', async (req, res) => {
  const { username, password } = req.body;  // 从请求体获取表单数据
  
  // 查询数据库
  const user = await Manager.findOne({ username });
  
  if (!user) {
    return res.render('admin/login/login', { error: '用户不存在' });
  }
  
  // 验证密码
  if (md5(password) !== user.password) {
    return res.render('admin/login/login', { error: '密码错误' });
  }
  
  // 登录成功，保存 session
  req.session.admin = {
    id: user._id,
    username: user.username,
  };
  
  res.redirect('/admin/main/index');  // 跳转到后台首页
});

module.exports = router;
```

### 2.3 路由匹配的优先级

```javascript
// 精确匹配优先
app.get('/user/profile', () => { ... });   // 匹配 /user/profile
app.get('/user/*', () => { ... });         // 匹配 /user/anything（通配符）

// 如果访问 /user/profile，会匹配第一个（精确匹配）

// 路由顺序很重要！
app.get('/user', handler1);    // 必须先写具体路由
app.get('/user/*', handler2);  // 再写通配符路由
```

### 2.4 路由参数（动态路由）

```javascript
// 路径中的 :param 是动态参数
router.get('/user/:id', async (req, res) => {
  const userId = req.params.id;  // 获取 URL 中的 id 参数
  // 访问 /user/123 → userId = '123'
  // 访问 /user/456 → userId = '456'
  
  const user = await User.findById(userId);
  res.json(user);
});
```

**URL 中的查询参数（Query String）**：
```javascript
// 访问 /users?page=1&limit=10
router.get('/users', async (req, res) => {
  const page = req.query.page;     // '1'
  const limit = req.query.limit;   // '10'
  
  // 分页查询
  const users = await User.find()
    .skip((page - 1) * limit)
    .limit(limit);
});
```

---

## 三、中间件（Middleware）— 过滤器

### 3.1 白话解释

**中间件**就是"在请求到达路由之前/之后，先经过的处理函数"。

继续用餐厅比喻：
```
顾客 → 安检（中间件1）→ 排队（中间件2）→ 服务员（路由处理）→ 上菜
```

每个中间件可以做一件事：
- 检查用户是否登录
- 记录日志
- 解析请求体
- 设置响应头
- 错误处理

### 3.2 中间件的格式

```javascript
// 中间件就是一个函数，接收 req、res、next 三个参数
function myMiddleware(req, res, next) {
  // 做一些事情...
  console.log('请求来了！');
  
  // 必须调用 next()，才会继续执行下一个中间件/路由
  next();
  
  // 或者不调用 next()，直接返回响应（请求在这里终止）
  // res.send('拦截了！');
}
```

**三个参数**：
- `req` — 请求对象（和路由里的 req 是同一个）
- `res` — 响应对象（和路由里的 res 是同一个）
- `next()` — **关键！** 调用它才会继续执行下一个中间件或路由

### 3.3 项目中的中间件（从 app.js 提取）

```javascript
const express = require('express');
const session = require('express-session');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const app = express();

// ━ 中间件 1：CORS 跨域
app.use(cors({
  origin: '*',           // 允许所有来源跨域
  credentials: true,     // 允许携带 Cookie
}));

// ━ 中间件 2：Cookie 解析
app.use(cookieParser());

// ━ 中间件 3：Session 配置
app.use(session({
  secret: 'keyboard cat',    // 签名 session ID
  resave: false,             // 不强制保存未修改的 session
  saveUninitialized: true,   // 保存未初始化的 session
  cookie: {
    maxAge: 1000 * 60 * 60 * 24  // session 有效期 1 天
  }
}));

// ━ 中间件 4：表单数据解析（application/x-www-form-urlencoded）
app.use(express.urlencoded({ extended: true }));

// ━ 中间件 5：JSON 数据解析（application/json）
app.use(express.json());

// ━ 中间件 6：静态文件服务（CSS、JS、图片）
app.use('/static', express.static(path.join(__dirname, 'static')));

// ━ 中间件 7：EJS 模板引擎配置
app.set('views', path.join(__dirname, 'views'));
app.engine('html', require('ejs').renderFile);
app.set('view engine', 'ejs');

// ━ 挂载路由（路由也是中间件的一种）
app.use('/', require('./routes'));

// ━ 错误处理中间件（放在最后）
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ code: 500, message: '服务器错误' });
});

app.listen(3000, () => {
  console.log('服务器启动在 3000 端口');
});
```

### 3.4 中间件的执行顺序（重要！）

```javascript
// 中间件按 app.use() 的顺序依次执行

app.use(middleware1);  // ① 先执行
app.use(middleware2);  // ② 再执行
app.get('/user', handler);  // ③ 最后执行路由

// 请求流程：
// 请求进来 → middleware1 → middleware2 → handler → 返回响应
```

**为什么顺序很重要？**
- `express.urlencoded()` 必须放在路由前面，否则 `req.body` 是空的
- `session` 必须放在需要认证的路由前面
- 错误处理中间件必须放在最后（它有 4 个参数）

### 3.5 项目中的认证中间件

**文件：routes/admin.js**
```javascript
// 认证中间件：检查是否登录
function adminAuth(req, res, next) {
  if (req.session.admin) {
    next();  // 已登录，放行
  } else {
    res.redirect('/admin/login');  // 未登录，跳转登录页
  }
}

// 使用认证中间件
router.get('/main/index', adminAuth, (req, res) => {
  res.render('admin/main/index', { title: '后台首页' });
});
```

**文件：routes/api.js**
```javascript
// API 认证中间件
function apiAuth(req, res, next) {
  if (req.session.admin) {
    req.admin = req.session.admin;  // 把用户信息挂到 req 上，供后续使用
    next();
  } else {
    res.json({ code: 401, message: '请先登录' });  // 返回 401 未授权
  }
}

// 使用 API 认证
router.get('/list', apiAuth, async (req, res) => {
  // 这里已经确认用户登录了
  const navs = await Nav.find();
  res.json({ code: 200, data: navs });
});
```

### 3.6 中间件的类型

| 类型 | 说明 | 示例 |
|------|------|------|
| **应用级中间件** | 整个应用使用 | `app.use(express.json())` |
| **路由级中间件** | 只对该路由生效 | `router.get('/user', auth, handler)` |
| **错误处理中间件** | 处理错误，4 个参数 | `(err, req, res, next) => {}` |
| **内置中间件** | Express 自带 | `express.json()`, `express.static()` |
| **第三方中间件** | npm 安装 | `cors`, `cookie-parser`, `express-session` |

---

## 四、req 和 res 对象 — 请求与响应

### 4.1 req（请求对象）

```javascript
// req 是浏览器发来的请求，包含所有信息

// ━ 获取 URL 路径
req.path        // '/admin/login'
req.url         // '/admin/login?redirect=home'
req.method      // 'GET' 或 'POST'

// ━ 获取路由参数（动态路由 :id）
req.params.id   // 访问 /user/123 → '123'

// ━ 获取查询参数（?key=value）
req.query.page  // 访问 /users?page=1 → 1

// ━ 获取请求头
req.headers['content-type']   // 'application/json'
req.headers['authorization']  // 'Bearer token123'

// ━ 获取请求体（POST/PUT 的数据）
req.body.username   // 表单或 JSON 数据
req.body.password

// ━ 获取 Session
req.session.admin   // 登录用户信息

// ━ 获取 Cookie
req.cookies.token   // Cookie 值
```

**req.body 是怎么来的？**
- 浏览器发送的数据，需要经过中间件解析才能到 `req.body`
- `express.urlencoded()` 解析表单数据（`application/x-www-form-urlencoded`）
- `express.json()` 解析 JSON 数据（`application/json`）
- 如果没有这些中间件，`req.body` 是 `undefined`

### 4.2 res（响应对象）

```javascript
// res 是服务器返回给浏览器的响应

// ━ 渲染模板（返回 HTML）
res.render('admin/login/login', { title: '登录' });
// 渲染 views/admin/login/login.html，传入 title 变量

// ━ 返回 JSON
res.json({ code: 200, data: users });
// 设置 Content-Type: application/json

// ━ 返回文本
res.send('Hello World');
// 自动设置 Content-Type: text/html

// ━ 重定向
res.redirect('/admin/main/index');
// 发送 302 状态码，浏览器跳转到新地址

// ━ 设置状态码
res.status(404).send('Not Found');

// ━ 设置响应头
res.set('Content-Type', 'application/json');
res.set('X-Custom-Header', 'value');

// ━ 发送文件
res.sendFile(path.join(__dirname, 'public', 'file.pdf'));

// ━ 结束响应（不推荐直接用）
res.end();
```

---

## 五、HTTP 模块（Node.js 内置）— 底层原理

### 5.1 白话解释

**`http` 模块**是 Node.js 内置的，让你不用 Express 也能创建服务器。

Express 其实是基于 `http` 模块封装的，它让你写得更简单。

### 5.2 用 http 模块创建服务器（最原始的方式）

```javascript
const http = require('http');  // 引入 http 模块

// 创建服务器
const server = http.createServer((req, res) => {
  // req = 请求对象
  // res = 响应对象
  
  console.log('收到请求：', req.method, req.url);
  
  // 设置响应头
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  
  // 写入响应体
  res.write('<h1>你好，世界！</h1>');
  
  // 结束响应（必须调用，否则浏览器会一直等待）
  res.end();
});

// 监听端口
server.listen(3000, () => {
  console.log('服务器启动在 http://localhost:3000');
});
```

### 5.3 http 模块 vs Express

| 特性 | http 模块 | Express |
|------|----------|---------|
| 路由 | 手动判断 `req.url` | 自动匹配，写法简洁 |
| 请求体解析 | 手动拼接 `req.on('data')` | `express.json()` 一行搞定 |
| 中间件 | 无 | 丰富的中间件系统 |
| 模板引擎 | 无 | 支持 EJS、Pug 等 |
| 学习难度 | 高（要自己写很多代码） | 低（API 封装好了） |
| 适用场景 | 学习原理 | 实际项目开发 |

### 5.4 用 http 模块实现路由（对比理解）

```javascript
const http = require('http');

const server = http.createServer((req, res) => {
  // 手动判断路由（Express 自动帮你做了）
  if (req.method === 'GET' && req.url === '/') {
    res.setHeader('Content-Type', 'text/html');
    res.end('<h1>首页</h1>');
    
  } else if (req.method === 'GET' && req.url === '/users') {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify([{ id: 1, name: '张三' }]));
    
  } else if (req.method === 'POST' && req.url === '/login') {
    // POST 请求体需要手动接收
    let body = '';
    req.on('data', chunk => {
      body += chunk;  // 数据可能是分块传来的
    });
    req.on('end', () => {
      const data = JSON.parse(body);  // 手动解析
      console.log('登录数据：', data);
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ code: 200, message: '登录成功' }));
    });
    
  } else {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'text/html');
    res.end('<h1>404 - 页面不存在</h1>');
  }
});

server.listen(3000);
```

**看到了吗？用 http 模块要写很多代码，而 Express 一行就搞定了：**

```javascript
// Express 版本（简洁多了！）
const express = require('express');
const app = express();

app.get('/', (req, res) => {
  res.send('<h1>首页</h1>');
});

app.get('/users', (req, res) => {
  res.json([{ id: 1, name: '张三' }]);
});

app.post('/login', (req, res) => {
  console.log('登录数据：', req.body);  // 自动解析，不需要手动拼接
  res.json({ code: 200, message: '登录成功' });
});

app.listen(3000);
```

---

## 六、完整的请求-响应流程（串起来理解）

### 6.1 用户访问登录页的完整流程

```
① 用户在浏览器输入：http://localhost:3000/admin/login
   ↓
② 浏览器发送 HTTP 请求：
   GET /admin/login HTTP/1.1
   Host: localhost:3000
   User-Agent: Mozilla/5.0
   ↓
③ Node.js 服务器收到请求（http 模块接收）
   ↓
④ 中间件依次处理：
   - CORS 中间件：检查跨域
   - cookie-parser：解析 Cookie
   - session：加载/创建 session
   - express.urlencoded：解析表单数据
   ↓
⑤ Express 路由匹配：
   找到 routes/admin.js → router.get('/login', handler)
   ↓
⑥ 路由处理函数执行：
   res.render('admin/login/login', { title: '登录' });
   ↓
⑦ EJS 模板引擎渲染 HTML：
   读取 views/admin/login/login.html
   替换 {{title}} 为 "登录"
   生成完整 HTML
   ↓
⑧ 服务器返回 HTTP 响应：
   HTTP/1.1 200 OK
   Content-Type: text/html; charset=utf-8
   
   <!DOCTYPE html>
   <html>
     <title>登录</title>
     ...
   </html>
   ↓
⑨ 浏览器收到响应，渲染页面
   显示登录表单
```

### 6.2 用户提交登录表单的完整流程

```
① 用户输入用户名密码，点击"登录"
   表单：method="POST" action="/admin/login"
   ↓
② 浏览器发送 HTTP 请求：
   POST /admin/login HTTP/1.1
   Host: localhost:3000
   Content-Type: application/x-www-form-urlencoded
   
   username=admin&password=123456
   ↓
③ Node.js 服务器收到请求
   ↓
④ 中间件处理：
   - express.urlencoded() 解析表单数据
   - req.body = { username: 'admin', password: '123456' }
   ↓
⑤ 路由匹配：router.post('/login', handler)
   ↓
⑥ 路由处理函数执行：
   const { username, password } = req.body;
   const user = await Manager.findOne({ username });
   if (md5(password) === user.password) {
     req.session.admin = { id: user._id, username };
     res.redirect('/admin/main/index');
   }
   ↓
⑦ 服务器返回 302 重定向响应：
   HTTP/1.1 302 Found
   Location: /admin/main/index
   Set-Cookie: session=xyz789; Path=/
   ↓
⑧ 浏览器收到 302，自动跳转到 /admin/main/index
   带着 Cookie: session=xyz789
   ↓
⑨ 服务器检查 session，确认已登录
   返回后台首页 HTML
```

---

## 七、请求头与响应头速查表

### 7.1 常用请求头

| 请求头 | 说明 | 示例 |
|--------|------|------|
| `Content-Type` | 请求体数据类型 | `application/json` 或 `application/x-www-form-urlencoded` |
| `Authorization` | 认证信息 | `Bearer token123` 或 `Basic username:password` |
| `Cookie` | Cookie 数据 | `session=abc123; theme=dark` |
| `User-Agent` | 浏览器信息 | `Mozilla/5.0 (Windows NT 10.0; Win64; x64)` |
| `Accept` | 期望的响应类型 | `application/json` 或 `text/html` |
| `Origin` | 请求来源（跨域用） | `http://localhost:8080` |
| `Referer` | 上一页地址 | `http://localhost:3000/login` |

### 7.2 常用响应头

| 响应头 | 说明 | 示例 |
|--------|------|------|
| `Content-Type` | 响应体数据类型 | `text/html; charset=utf-8` |
| `Set-Cookie` | 设置 Cookie | `session=xyz789; Path=/; HttpOnly` |
| `Location` | 重定向地址 | `/admin/main/index` |
| `Cache-Control` | 缓存策略 | `no-cache` 或 `max-age=3600` |
| `Access-Control-Allow-Origin` | CORS 允许的来源 | `*` 或 `http://localhost:8080` |

---

## 八、常见面试题

### 8.1 什么是 HTTP？

> HTTP 是超文本传输协议，是浏览器和服务器之间通信的规则。基于请求-响应模式：浏览器发请求，服务器返回响应。

### 8.2 GET 和 POST 的区别？

| 特性 | GET | POST |
|------|-----|------|
| 用途 | 获取数据 | 提交数据 |
| 参数位置 | URL 查询字符串 | 请求体 |
| 可缓存 | 可以 | 不可以 |
| 长度限制 | 有（URL 长度限制） | 无（理论上） |
| 安全性 | 低（参数暴露在 URL） | 相对较高 |

### 8.3 什么是中间件？中间件有什么用？

> 中间件是介于请求和响应之间的处理函数，可以拦截请求，做一些处理后再放行。
> 
> 用途：
> - 解析请求体（express.json、express.urlencoded）
> - 会话管理（express-session）
> - 认证授权（检查是否登录）
> - 日志记录
> - 错误处理
> - 跨域处理（cors）

### 8.4 中间件的 next() 作用是什么？

> `next()` 是中间件中的一个函数，调用它表示"当前中间件处理完毕，继续执行下一个中间件或路由"。如果不调用 `next()`，请求会在当前中间件终止，不会再往后执行。

### 8.5 请求体和响应体是什么？

> - **请求体（Request Body）**：POST/PUT 请求中发送给服务器的数据，比如表单数据、JSON 数据。
> - **响应体（Response Body）**：服务器返回给浏览器的内容，比如 HTML 页面、JSON 数据、图片等。

### 8.6 常见 HTTP 状态码？

> - 200：成功
> - 301/302：重定向
> - 400：请求错误
> - 401：未授权（未登录）
> - 403：禁止访问（无权限）
> - 404：找不到页面
> - 500：服务器内部错误

---

## 九、总结（一张图搞定）

```
┌─────────────┐         HTTP 请求          ┌──────────────────┐
│   浏览器     │ ──────────────────────>    │   Node.js 服务器   │
│  (前端)     │                              │  (后端/Express)   │
└─────────────┐                              └────────┬─────────┘
                                                       │
                                                       │ ① 中间件处理
                                                       │    - CORS
                                                       │    - Session
                                                       │    - 解析请求体
                                                       │
                                                       │ ② 路由匹配
                                                       │    GET /users → 路由 A
                                                       │    POST /login → 路由 B
                                                       │
                                                       │ ③ 业务逻辑
                                                       │    - 查询数据库
                                                       │    - 处理数据
                                                       │
                                                       │ ④ 返回响应
                                                       │    res.render() → HTML
                                                       │    res.json() → JSON
                                                       │    res.redirect() → 重定向
                                                       │
┌─────────────┐         HTTP 响应          ┌──────────────────┐
│   浏览器     │ <─────────────────────     │   Node.js 服务器   │
│  (前端)     │                              │  (后端/Express)   │
└─────────────┘                              └──────────────────┘
```

**核心思想**：
1. **HTTP** 是规则，定义了请求和响应的格式
2. **路由** 是根据 URL 分发给不同处理函数
3. **中间件** 是在路由前后做额外处理（解析、认证、日志等）
4. **req** 是浏览器发来的请求，`res` 是服务器返回的响应
5. **请求体** 是提交的数据，**响应体** 是返回的数据
6. **请求头/响应头** 是附加信息（格式、认证、Cookie 等）

---

## 十、练习建议

1. **手动创建 http 服务器**，不借助 Express，理解底层原理
2. **加 console.log** 到每个中间件和路由，观察请求流程
3. **用 Postman 或 Apifox** 发送请求，观察请求头和响应头
4. **修改状态码**，观察浏览器不同的反应（200、302、404、500）
5. **注释掉某个中间件**，观察请求体解析是否还生效

**祝你考试顺利！💪**
