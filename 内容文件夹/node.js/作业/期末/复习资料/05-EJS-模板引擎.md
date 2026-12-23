# EJS 模板引擎 — 全解

> 基于本项目（express_cms + simple-shop-admin）逐行拆解，所有方法和属性都写清楚了。

---

## 第一步：什么是 EJS？

**白话：** EJS 是一个模板引擎，让你在 HTML 里写 JavaScript 代码，动态生成页面。

**类比：**
- 普通 HTML = 印刷好的传单，所有人看到的一样
- EJS 模板 = 可以填字的表格，每个人看到的內容不一样

**为什么需要模板引擎？**
- 没有模板引擎：每次页面内容变了，都要改 HTML 文件
- 有了模板引擎：HTML 文件不变，内容从数据库动态取

---

## 第二步：配置 EJS

### app.set() — 设置模板引擎

```javascript
app.set('view engine', 'ejs')   // 告诉 Express 用 EJS 作为模板引擎
app.set('views', './views')     // 告诉 Express 模板文件放在哪个目录
```

| 配置项 | 作用 | 本项目中的值 |
|--------|------|-------------|
| `view engine` | 模板引擎类型 | `'ejs'` |
| `views` | 模板文件存放目录 | `'./views'` |

**白话：** 告诉 Express 两件事：
1. 我用的模板引擎是 EJS（`.ejs` 或 `.html` 后缀的文件）
2. 模板文件放在 `views` 目录里

---

## 第三步：渲染模板

### res.render() — 渲染模板文件

```javascript
res.render('admin/login/login', {
    title: '登录页面',
    message: '请输入账号密码'
})
```

| 参数 | 说明 |
|------|------|
| `'admin/login/login'` | 模板文件路径（相对于 views 目录） |
| `{ title, message }` | 传给模板的数据 |

**白话：** `res.render()` 告诉 Express：
1. 去 views 目录下找 `admin/login/login.ejs` 这个文件
2. 把 `{ title, message }` 这些数据传入模板
3. 模板引擎把模板和数据合在一起，生成 HTML 返回给用户

**路径说明：**
- `res.render('admin/login/login')` → 找 `views/admin/login/login.ejs`
- `res.render('admin/login/login.html')` → 找 `views/admin/login/login.html`
- 可以省略 `.ejs` 或 `.html` 后缀

---

## 第四步：EJS 基本语法

### 4.1 输出变量

```html
<!-- 不转义输出（可以包含 HTML 标签） -->
<p><%= title %></p>

<!-- 转义输出（HTML 标签会被转义，安全） -->
<p><%- content %></p>
```

| 语法 | 说明 | 示例 |
|------|------|------|
| `<%= 变量 %>` | 输出变量（自动转义 HTML） | `<%= title %>` |
| `<%- 变量 %>` | 输出变量（不转义 HTML） | `<%- content %>` |

**白话：**
- `<%= %>` 是最常用的，输出变量值，会自动转义 HTML 标签（防止 XSS 攻击）
- `<%- %>` 不转义，可以输出 HTML 标签。用在内容里确实有 HTML 标签的时候

**示例：**

```javascript
// 路由中
res.render('index', {
    title: '我的网站',
    content: '<h1>标题</h1><p>这是内容</p>'
})
```

```html
<!-- EJS 模板 -->
<h1><%= title %></h1>      <!-- 输出: 我的网站 -->
<%- content %>               <!-- 输出: <h1>标题</h1><p>这是内容</p> -->
```

### 4.2 执行 JavaScript 代码

```html
<% if (user) { %>
    <p>欢迎，<%= user.name %></p>
<% } else { %>
    <p>请先登录</p>
<% } %>
```

| 语法 | 说明 |
|------|------|
| `<% 代码 %>` | 执行 JavaScript 代码，不输出任何内容 |
| `<%= 表达式 %>` | 执行表达式并输出结果 |
| `<%- 表达式 %>` | 执行表达式并输出结果（不转义） |

**白话：** `<% %>` 里面写 JavaScript 代码（if/for/while 等），代码执行完不输出任何东西。`<%= %>` 才是输出内容的。

### 4.3 循环

```html
<ul>
    <% navs.forEach(function(nav) { %>
        <li><a href="<%= nav.url %>"><%= nav.title %></a></li>
    <% }) %>
</ul>
```

**白话：** 在 `<% %>` 里写 for 循环或 forEach，循环体里面用 `<%= %>` 输出变量。

**其他循环写法：**

```html
<!-- for 循环 -->
<% for (var i = 0; i < list.length; i++) { %>
    <p><%= list[i] %></p>
<% } %>

<!-- for...of 循环 -->
<% for (var item of list) { %>
    <p><%= item %></p>
<% } %>
```

---

## 第五步：项目中的模板文件结构

**本项目（express_cms）的模板结构：**

```
views/
└── admin/
    ├── login/
    │   └── login.html          # 登录页面
    ├── main/
    │   └── index.html          # 后台首页
    ├── manager/
    │   ├── index.html          # 管理员列表
    │   ├── add.html            # 添加管理员
    │   └── edit.html           # 编辑管理员
    ├── nav/
    │   └── add.html            # 添加导航
    ├── user/
    │   └── add.html            # 添加用户
    └── public/
        ├── page_header.html    # 公共头部（引入 CSS/JS）
        ├── page_aside.html     # 公共侧边栏（导航菜单）
        ├── error.html          # 错误提示页面
        └── success.html        # 成功提示页面
```

---

## 第六步：include 引入公共模板

### <%- include() %> — 引入其他模板文件

**page_header.html（公共头部）：**

```html
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>后台管理系统</title>
    <link rel="stylesheet" href="/admin/bootstrap/css/bootstrap.css">
    <link rel="stylesheet" href="/admin/css/basic.css">
    <script type="text/javascript" src="/admin/bootstrap/js/jquery-1.10.1.js"></script>
    <script type="text/javascript" src="/admin/js/base.js"></script>
```

**main/index.html（后台首页）：**

```html
<%- include("../public/page_header.html") %>

<nav class="navbar navbar-inverse">
    <!-- 导航栏内容 -->
</nav>

<div class="container-fluid">
    <div class="row">
        <div class="col-sm-2">
            <%- include("../public/page_aside.html") %>
        </div>
        <div class="col-sm-10">
            <iframe name="rightMain" src="/admin/welcome"></iframe>
        </div>
    </div>
</div>
```

**白话：** `<%- include("路径") %>` 把另一个模板文件的内容"粘贴"到当前位置。

**注意：**
1. 路径是相对于当前文件的
2. 用 `<%- include() %>` 而不是 `<%= include() %>`，因为 include 返回的是 HTML 字符串，不需要转义
3. 引入的路径要用 `../` 向上跳转目录

---

## 第七步：项目中的模板使用

### 7.1 登录页面（login.html）

```javascript
// 路由
router.get("/", (req, res) => {
    res.render("admin/login/login.html")
})
```

```html
<!-- views/admin/login/login.html -->
<!DOCTYPE HTML>
<html>
<head>
    <title>用户登录</title>
    <link rel="stylesheet" href="/admin/css/login.css">
</head>
<body>
    <div class="container">
        <div id="login">
            <form action="/admin/login/doLogin" method="post" id="myform">
                <input type="text" name="username" placeholder="管理员姓名">
                <input type="password" name="password" placeholder="管理员密码">
                <input type="text" name="verify" placeholder="验证码">
                <img src="/admin/login/verify" onclick="this.src='/admin/login/verify?mt='+Math.random()">
                <input type="submit" value="登录">
            </form>
        </div>
    </div>
</body>
</html>
```

**白话：** 登录页面就是一个普通 HTML 页面，里面有一个表单，提交到 `/admin/login/doLogin`。

### 7.2 错误页面（error.html）

```html
<!-- views/admin/public/error.html -->
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>操作失败</title>
    <meta http-equiv="refresh" content="3;url=<%=redirectUrl%>">
    <link rel="stylesheet" href="/admin/bootstrap/css/bootstrap.css">
</head>
<body>
    <div class="container" style="margin-top: 100px;width: 600px;">
        <div class="alert alert-danger">
            <h2><%=message%></h2>
            <p>如果您不做出选择，将在 3秒后跳转到第一个链接地址。</p>
        </div>
    </div>
</body>
</html>
```

**白话：** 错误页面用了两个 EJS 特性：
1. `<%=redirectUrl%>` — 输出重定向的 URL
2. `<%=message%>` — 输出错误信息
3. `<meta http-equiv="refresh" content="3;url=...">` — 3 秒后自动跳转

**调用方式：**
```javascript
res.render("admin/public/error.html", {
    redirectUrl: "/admin/login",
    message: "图形验证码输入错误"
})
```

### 7.3 成功页面（success.html）

```html
<!-- views/admin/public/success.html -->
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>操作成功</title>
    <meta http-equiv="refresh" content="2;url=<%=redirectUrl%>">
    <link rel="stylesheet" href="/admin/bootstrap/css/bootstrap.css">
</head>
<body>
    <div class="container" style="margin-top: 100px;width: 600px;">
        <div class="alert alert-success">
            <h2><%=message%></h2>
            <p>如果您不做出选择，将在 3秒后跳转到第一个链接地址。</p>
        </div>
    </div>
</body>
</html>
```

**调用方式：**
```javascript
res.render("admin/public/success.html", {
    redirectUrl: "/admin",
    message: "登录成功"
})
```

---

## 第八步：EJS 常用技巧

### 8.1 条件判断

```html
<% if (user) { %>
    <p>欢迎，<%= user.name %></p>
    <a href="/logout">退出</a>
<% } else { %>
    <p>请先<a href="/login">登录</a></p>
<% } %>
```

### 8.2 三元运算符

```html
<p>状态：<%= user.status === 1 ? '正常' : '禁用' %></p>
```

### 8.3 默认值

```html
<p>昵称：<%= user.nickname || '匿名用户' %></p>
```

### 8.4 遍历数组

```html
<ul>
    <% navs.forEach(function(nav, index) { %>
        <li class="<%= index === 0 ? 'active' : '' %>">
            <a href="<%= nav.url %>"><%= nav.title %></a>
        </li>
    <% }) %>
</ul>
```

### 8.5 转义 HTML

```javascript
// 路由中
const content = '<script>alert("xss")</script>'
res.render('page', { content: content })
```

```html
<!-- <%= %> 会自动转义，输出: &lt;script&gt;alert("xss")&lt;/script&gt; -->
<p><%= content %></p>

<!-- <%- %> 不转义，直接输出 HTML 标签 -->
<%- content %>
```

---

## EJS 方法速查表

| 语法 | 作用 | 示例 |
|------|------|------|
| `<%= 变量 %>` | 输出变量（自动转义 HTML） | `<%= title %>` |
| `<%- 变量 %>` | 输出变量（不转义 HTML） | `<%- content %>` |
| `<% 代码 %>` | 执行 JavaScript 代码 | `<% if (user) { %>...<% } %>` |
| `<%- include("路径") %>` | 引入其他模板文件 | `<%- include("../public/header.html") %>` |

| app.set() 配置 | 作用 | 示例 |
|----------------|------|------|
| `view engine` | 模板引擎类型 | `app.set('view engine', 'ejs')` |
| `views` | 模板目录 | `app.set('views', './views')` |

| res.render() 参数 | 作用 | 示例 |
|-------------------|------|------|
| 第一个参数 | 模板文件路径（相对于 views） | `res.render('admin/login/login')` |
| 第二个参数 | 传给模板的数据对象 | `res.render('index', { title: '首页' })` |

---

> **考试重点：**
> 1. `res.render()` 渲染模板
> 2. `<%= 变量 %>` 输出变量（转义）
> 3. `<%- 变量 %>` 输出变量（不转义）
> 4. `<% if/for/forEach %>` 控制流
> 5. `<%- include() %>` 引入公共模板
> 6. 模板路径相对于 views 目录
> 7. 条件判断和三目运算符的用法
