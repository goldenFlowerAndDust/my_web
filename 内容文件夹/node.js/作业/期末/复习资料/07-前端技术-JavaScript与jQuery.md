# 前端技术 — jQuery、Bootstrap、iFrame 全解

> 基于本项目（express_cms + simple-shop-admin）逐行拆解，所有方法和属性都写清楚了。

---

## 第一部分：jQuery

### 什么是 jQuery？

**白话：** jQuery 是一个 JavaScript 库，简化了 DOM 操作、事件处理、Ajax 请求等。

**引入方式：**
```html
<script type="text/javascript" src="/admin/bootstrap/js/jquery-1.10.1.js"></script>
```

---

### jQuery 基本语法

```javascript
$(selector).action()
```

| 部分 | 说明 |
|------|------|
| `$` | jQuery 的缩写 |
| `selector` | 选择器，选择要操作的元素 |
| `.action()` | 要执行的操作 |

**等价写法：**
```javascript
jQuery(selector).action()
```

---

### 常用选择器

| 选择器 | 作用 | 示例 |
|--------|------|------|
| `*` | 所有元素 | `$('*')` |
| `element` | 标签选择器 | `$('div')` |
| `.class` | 类选择器 | `$('.aside')` |
| `#id` | ID 选择器 | `$('#login')` |
| `selector1 selector2` | 后代选择器 | `$('.aside h4')` |
| `selector1, selector2` | 多选器 | `$('h4, ul')` |

---

### jQuery 常用方法

#### 1. 文档加载完成

```javascript
$(function () {
    // 文档加载完成后执行
    app.init()
})

// 等价于
$(document).ready(function () {
    app.init()
})
```

**白话：** 等页面所有元素都加载好了，再执行 JavaScript 代码。不然你操作一个还没加载出来的元素，会报错。

#### 2. 点击事件

```javascript
$('.delete').click(function () {
    const flag = confirm('您确定要删除吗?')
    return flag
})
```

| 方法 | 作用 | 示例 |
|------|------|------|
| `.click(fn)` | 绑定点击事件 | `$('.btn').click(fn)` |
| `.on('click', fn)` | 绑定事件（推荐） | `$('.btn').on('click', fn)` |
| `.on('click', '.btn', fn)` | 事件委托（动态元素） | — |

#### 3. 显示/隐藏

```javascript
$('.aside ul').slideToggle()  // 切换显示/隐藏（带动画）
```

| 方法 | 作用 | 示例 |
|------|------|------|
| `.show()` | 显示元素 | `$('.box').show()` |
| `.hide()` | 隐藏元素 | `$('.box').hide()` |
| `.slideToggle()` | 切换显示/隐藏（滑动动画） | `$('.box').slideToggle()` |
| `.fadeIn()` | 淡入显示 | `$('.box').fadeIn()` |
| `.fadeOut()` | 淡出隐藏 | `$('.box').fadeOut()` |
| `.toggle()` | 切换显示/隐藏 | `$('.box').toggle()` |

#### 4. 获取/设置元素内容

```javascript
// 获取文本内容
let text = $('.title').text()

// 设置文本内容
$('.title').text('新标题')

// 获取 HTML 内容（包含标签）
let html = $('.content').html()

// 设置 HTML 内容
$('.content').html('<h1>新标题</h1>')

// 获取/设置属性
let href = $('a').attr('href')
$('a').attr('href', '/new-url')

// 获取/设置值（表单元素）
let val = $('input').val()
$('input').val('新值')
```

| 方法 | 作用 | 示例 |
|------|------|------|
| `.text()` | 获取/设置文本内容 | `$('.box').text('新内容')` |
| `.html()` | 获取/设置 HTML 内容 | `$('.box').html('<b>加粗</b>')` |
| `.attr(name)` | 获取/设置属性 | `$('a').attr('href')` |
| `.val()` | 获取/设置表单值 | `$('input').val()` |
| `.css(property)` | 获取/设置样式 | `$('.box').css('color', 'red')` |

#### 5. 操作 DOM 元素

```javascript
// 获取子元素
$('.aside h4').siblings('ul')  // 获取同级的 ul 元素

// 获取父元素
$('.list-group-item').parent()  // 获取父元素

// 获取第一个/最后一个
$('.list').first()   // 第一个
$('.list').last()    // 最后一个

// 遍历
$('.list-group-item').each(function (index, element) {
    console.log(index, $(element))
})
```

| 方法 | 作用 | 示例 |
|------|------|------|
| `.children()` | 获取直接子元素 | `$('.parent').children()` |
| `.siblings()` | 获取同级元素 | `$('.item').siblings()` |
| `.parent()` | 获取父元素 | `$('.item').parent()` |
| `.find(selector)` | 查找后代元素 | `$('.parent').find('.child')` |
| `.eq(index)` | 获取指定索引的元素 | `$('.item').eq(0)` |
| `.first()` | 获取第一个元素 | `$('.items').first()` |
| `.last()` | 获取最后一个元素 | `$('.items').last()` |
| `.each(fn)` | 遍历元素 | `$('.items').each(function(){})` |

#### 6. 事件绑定

```javascript
// 点击事件
$('.delete').click(function () {
    const flag = confirm('您确定要删除吗?')
    return flag
})

// 窗口 resize 事件
$(window).resize(function () {
    app.resizeIframe()
})

// 图片点击刷新
$('#verify_img').click(function () {
    this.src = '/admin/login/verify?mt=' + Math.random()
})
```

| 事件 | 说明 | 示例 |
|------|------|------|
| `click` | 点击 | `$('.btn').click(fn)` |
| `resize` | 窗口大小改变 | `$(window).resize(fn)` |
| `load` | 页面加载完成 | `$(window).load(fn)` |
| `submit` | 表单提交 | `$('form').submit(fn)` |
| `change` | 值改变 | `$('select').change(fn)` |
| `keydown` | 键盘按下 | `$('input').keydown(fn)` |

---

### 项目中的 jQuery 使用（base.js）

**本项目 app.js 中的写法：**

```javascript
$(function () {
    app.init()
})

var app = {
    init() {
        this.toggleAside()      // 初始化侧边栏折叠
        this.deleteConfirm()     // 初始化删除确认
        this.resizeIframe()      // 初始化 iframe 高度
    },

    deleteConfirm() {
        // 删除确认
        $('.delete').click(function () {
            const flag = confirm('您确定要删除吗?')
            return flag
        })
    },

    resizeIframe() {
        // 调整 iframe 高度
        const heights = document.documentElement.clientHeight - 100
        document.getElementById('rightMain').height = heights
    },

    toggleAside() {
        // 侧边栏折叠/展开
        $('.aside h4').click(function () {
            $(this).siblings('ul').slideToggle()
        })
    }
}

$(window).resize(function () {
    app.resizeIframe()
})
```

**逐行解释：**

1. **`$(function () { app.init() })`** — 页面加载完成后，调用 `app.init()` 初始化所有功能。

2. **`app.toggleAside()`** — 点击侧边栏的标题（`<h4>`），展开/折叠下面的列表（`<ul>`）。
   - `$(this)` — 当前点击的 `<h4>` 元素
   - `.siblings('ul')` — 获取同级的 `<ul>` 元素
   - `.slideToggle()` — 切换显示/隐藏（带滑动动画）

3. **`app.deleteConfirm()`** — 点击带有 `delete` 类名的删除按钮时，弹出确认对话框。
   - `confirm('您确定要删除吗?')` — 浏览器自带的确认对话框
   - `return flag` — 如果用户点"取消"，返回 false，阻止链接跳转

4. **`app.resizeIframe()`** — 根据窗口高度动态调整 iframe 的高度。
   - `document.documentElement.clientHeight` — 获取窗口可视区域高度
   - `- 100` — 减去顶部导航栏等占用的空间
   - `document.getElementById('rightMain').height` — 设置 iframe 的高度

5. **`$(window).resize(...)`** — 窗口大小改变时，重新调整 iframe 高度。

---

## 第二部分：Bootstrap

### 什么是 Bootstrap？

**白话：** Bootstrap 是一个 CSS 框架，提供了一整套现成的样式和组件（按钮、导航栏、表格、表单等），让你快速搭建页面。

**引入方式：**
```html
<link rel="stylesheet" href="/admin/bootstrap/css/bootstrap.css">
```

---

### Bootstrap 网格系统

**白话：** Bootstrap 把页面分成 12 列，你可以指定每个元素占几列。

```html
<div class="container-fluid">
    <div class="row">
        <div class="col-sm-2">    <!-- 占 2 列（小屏幕） -->
            侧边栏
        </div>
        <div class="col-sm-10">   <!-- 占 10 列（小屏幕） -->
            主内容区
        </div>
    </div>
</div>
```

| 类名 | 说明 |
|------|------|
| `container` | 固定宽度容器 |
| `container-fluid` | 全宽容器 |
| `row` | 行 |
| `col-sm-2` | 小屏幕占 2 列 |
| `col-sm-10` | 小屏幕占 10 列 |

**列的响应式断点：**

| 类名前缀 | 屏幕宽度 | 说明 |
|----------|---------|------|
| `col-` | <576px | 超小屏幕（手机） |
| `col-sm-` | ≥576px | 小屏幕（平板竖屏） |
| `col-md-` | ≥768px | 中等屏幕（平板横屏） |
| `col-lg-` | ≥992px | 大屏幕（桌面） |
| `col-xl-` | ≥1200px | 超大屏幕 |

---

### Bootstrap 常用组件

#### 导航栏

```html
<nav class="navbar navbar-inverse" role="navigation">
    <div class="container-fluid">
        <div class="navbar-header">
            <img src="/admin/images/node.jpg" height="44px;" />
        </div>
        <div class="collapse navbar-collapse" id="example-navbar-collapse">
            <ul class="nav navbar-nav navbar-right">
                <li><a>欢迎您,admin</a></li>
                <li><a href="#">安全退出</a></li>
            </ul>
        </div>
    </div>
</nav>
```

| 类名 | 作用 |
|------|------|
| `navbar` | 导航栏基础样式 |
| `navbar-inverse` | 深色导航栏 |
| `navbar-header` | 导航栏头部（logo） |
| `navbar-collapse` | 可折叠的内容 |
| `navbar-nav` | 导航链接列表 |
| `navbar-right` | 链接靠右对齐 |

#### 提示框（Alert）

```html
<!-- 错误提示 -->
<div class="alert alert-danger">
    <h2>图形验证码输入错误</h2>
</div>

<!-- 成功提示 -->
<div class="alert alert-success">
    <h2>登录成功</h2>
</div>
```

| 类名 | 颜色 | 作用 |
|------|------|------|
| `alert-danger` | 红色 | 错误/失败 |
| `alert-success` | 绿色 | 成功 |
| `alert-warning` | 黄色 | 警告 |
| `alert-info` | 蓝色 | 信息 |

#### 列表组

```html
<ul class="aside">
    <li>
        <h4>管理员管理</h4>
        <ul>
            <li class="list-group-item">
                <a href="/admin/manager">管理员列表</a>
            </li>
            <li class="list-group-item">
                <a href="/admin/manager/add">增加管理员</a>
            </li>
        </ul>
    </li>
</ul>
```

| 类名 | 作用 |
|------|------|
| `list-group` | 列表组容器 |
| `list-group-item` | 列表项 |

---

## 第三部分：iFrame

### 什么是 iFrame？

**白话：** iFrame 是一个"网页里的网页"，可以在一个页面里嵌入另一个页面。项目中用 iFrame 实现了后台管理系统的"侧边栏 + 主内容区"布局。

### 项目中的 iFrame 使用

**main/index.html：**

```html
<iframe name="rightMain"
        style="border:none;"
        id="rightMain"
        src="/admin/welcome"
        frameborder="false"
        scrolling="auto"
        width="100%"
        height="100%">
</iframe>
```

**侧边栏链接（page_aside.html）：**

```html
<a href="/admin/manager" target="rightMain">管理员列表</a>
<a href="/admin/manager/add" target="rightMain">增加管理员</a>
```

**白话：**
- `<iframe>` 创建了一个嵌入的网页，初始加载 `/admin/welcome`
- `name="rightMain"` 给 iframe 起了个名字
- 侧边栏的 `<a>` 标签加了 `target="rightMain"`，点击后链接在 iframe 里打开，而不是跳转到新页面
- 这样实现了"左边点菜单，右边换内容"的效果，不用刷新整个页面

| 属性 | 作用 | 示例 |
|------|------|------|
| `src` | iframe 加载的页面 | `src="/admin/welcome"` |
| `name` | iframe 的名字（用于 target） | `name="rightMain"` |
| `width` | 宽度 | `width="100%"` |
| `height` | 高度 | `height="100%"` |
| `frameborder` | 边框 | `frameborder="0"` |
| `scrolling` | 滚动条 | `scrolling="auto"` |
| `style="border:none"` | 无边框 | `style="border:none;"` |

---

## 第四部分：表单

### 文件上传表单

**login.html：**

```html
<form action="/admin/login/doLogin" method="post" id="myform">
    <input type="text" name="username" id="username">
    <input type="password" name="password" id="password">
    <input type="text" name="verify" id="verify">
    <input type="submit" name="dosubmit" value="登录">
</form>
```

**nav.js（文件上传表单）：**

```html
<form action="/admin/nav/doAdd" method="post" enctype="multipart/form-data">
    <input type="text" name="title" placeholder="导航标题">
    <input type="file" name="pic" accept="image/*">
    <button type="submit">提交</button>
</form>
```

| 属性 | 作用 | 说明 |
|------|------|------|
| `action` | 表单提交的 URL | `action="/admin/login/doLogin"` |
| `method` | 提交方式 | `method="post"` |
| `enctype` | 编码类型 | **文件上传必须加** `enctype="multipart/form-data"` |
| `name` | 字段名 | 后端通过 `req.body.字段名` 获取 |
| `type="file"` | 文件选择器 | `<input type="file" name="pic">` |
| `accept` | 允许的文件类型 | `accept="image/*"` 只允许图片 |

> **重点：** 文件上传的表单必须加 `enctype="multipart/form-data"`，否则文件传不过去！

---

## 第五部分：silly-datetime 日期格式化

### 引入

```javascript
const sd = require('silly-datetime')
```

### 使用方法

```javascript
let day = sd.format(new Date(), 'YYYYMMDD')
// 输出：'20200703'
```

| 参数 | 说明 |
|------|------|
| `new Date()` | 当前时间 |
| `'YYYYMMDD'` | 格式化模板 |

| 格式符 | 说明 | 示例 |
|--------|------|------|
| `YYYY` | 4 位年份 | `2020` |
| `YY` | 2 位年份 | `20` |
| `MM` | 2 位月份 | `07` |
| `DD` | 2 位日期 | `03` |
| `HH` | 24 小时制小时 | `14` |
| `hh` | 12 小时制小时 | `02` |
| `mm` | 分钟 | `30` |
| `ss` | 秒 | `45` |

---

## 第六部分：mkdirp 创建目录

### 引入

```javascript
const mkdirp = require('mkdirp')
```

### 使用方法

```javascript
await mkdirp(dir)  // 异步创建目录（包括多级目录）
```

**白话：** `mkdirp` 可以创建多级目录。比如 `static/upload/20200703/images`，即使前面的目录不存在，也会自动创建。

| 方法 | 作用 | 示例 |
|------|------|------|
| `mkdirp(dir)` | 异步创建目录 | `await mkdirp('a/b/c')` |
| `mkdirpSync(dir)` | 同步创建目录 | `mkdirpSync('a/b/c')` |

---

## 前端技术速查表

| 类别 | 方法/属性 | 作用 | 示例 |
|------|----------|------|------|
| jQuery | `$(selector)` | 选择元素 | `$('.btn')` |
| jQuery | `.click(fn)` | 绑定点击事件 | `$('.btn').click(fn)` |
| jQuery | `.slideToggle()` | 切换显示/隐藏 | `$('.box').slideToggle()` |
| jQuery | `.siblings()` | 获取同级元素 | `$(this).siblings('ul')` |
| jQuery | `.text()` | 获取/设置文本 | `$('.title').text('新标题')` |
| jQuery | `.attr(name)` | 获取/设置属性 | `$('a').attr('href')` |
| jQuery | `.val()` | 获取/设置值 | `$('input').val()` |
| jQuery | `.each(fn)` | 遍历元素 | `$('.items').each(fn)` |
| jQuery | `$(window).resize()` | 窗口 resize | `$(window).resize(fn)` |
| Bootstrap | `container-fluid` | 全宽容器 | `<div class="container-fluid">` |
| Bootstrap | `col-sm-2` | 占 2 列 | `<div class="col-sm-2">` |
| Bootstrap | `alert-danger` | 错误提示 | `<div class="alert alert-danger">` |
| Bootstrap | `alert-success` | 成功提示 | `<div class="alert alert-success">` |
| Bootstrap | `navbar` | 导航栏 | `<nav class="navbar">` |
| Bootstrap | `list-group-item` | 列表项 | `<li class="list-group-item">` |
| iFrame | `src` | 加载页面 | `<iframe src="/page">` |
| iFrame | `name` | iframe 名字 | `<iframe name="rightMain">` |
| iFrame | `target` | 指定打开位置 | `<a target="rightMain">` |
| 表单 | `enctype` | 编码类型 | `enctype="multipart/form-data"` |
| 表单 | `type="file"` | 文件选择器 | `<input type="file" name="pic">` |
| 日期 | `sd.format()` | 格式化日期 | `sd.format(new Date(), 'YYYYMMDD')` |
| 目录 | `mkdirp()` | 创建目录 | `await mkdirp('a/b/c')` |

---

> **考试重点：**
> 1. jQuery 基本语法：`$(selector).action()`
> 2. 常用选择器：`$()`、`.class`、`#id`、`$(this)`
> 3. 常用方法：`.click()`、`.slideToggle()`、`.siblings()`、`.text()`
> 4. Bootstrap 网格系统：`col-sm-2`、`col-sm-10`
> 5. Bootstrap 组件：`alert`、`navbar`、`list-group-item`
> 6. iFrame 的作用和 `target` 属性
> 7. 表单 `enctype="multipart/form-data"`
> 8. `sd.format()` 日期格式化
> 9. `mkdirp()` 创建目录
