# Multer 文件上传 — 全解

> 基于本项目（express_cms + simple-shop-admin）逐行拆解，所有方法和属性都写清楚了。

---

## 第一步：引入 Multer

```javascript
const multer = require('multer')
const path = require('path')
```

**这是啥意思？**  
`multer` 是 Express 的文件上传中间件，专门处理 `multipart/form-data` 类型的数据（也就是文件表单）。`path` 是 Node.js 内置模块，用来处理文件路径。

**白话：** 用户上传文件时，浏览器会把文件数据包装成特殊格式（`multipart/form-data`），Express 默认解析不了，`multer` 就是专门解析这个的。

---

## 第二步：理解 Storage（存储配置）

`multer` 的核心是 `storage` 配置，告诉它文件上传后存到哪、文件名叫什么。

### multer.diskStorage() — 文件存在本地磁盘

```javascript
var storage = multer.diskStorage({
    destination: (req, file, cb) => {
        // 决定文件存到哪个文件夹
        cb(null, 'static/upload')
    },
    filename: (req, file, cb) => {
        // 决定文件叫什么名字
        cb(null, 'test.jpg')
    }
})
```

**白话：** `diskStorage` 就是把上传的文件保存到服务器的硬盘上，不是存到内存里。

| 参数 | 说明 |
|------|------|
| `destination` | 回调函数，决定文件存到哪个文件夹 |
| `filename` | 回调函数，决定文件叫什么名字 |
| `cb` | 回调函数，`cb(null, 值)` 表示成功，`cb(错误)` 表示失败 |

**destination 回调函数的参数：**

| 参数 | 说明 |
|------|------|
| `req` | 请求对象，可以获取用户信息 |
| `file` | 文件信息对象，包含文件的名字、类型、大小等 |
| `cb` | 回调函数，`cb(null, dir)` 告诉 multer 文件存到哪 |

**file 对象包含的属性：**

| 属性 | 说明 | 示例 |
|------|------|------|
| `file.fieldname` | 表单中 file input 的 name 属性 | `'pic'` |
| `file.originalname` | 用户上传时的原始文件名 | `'照片.jpg'` |
| `file.encoding` | 文件编码 | `'7bit'` |
| `file.mimetype` | 文件的 MIME 类型 | `'image/jpeg'` |
| `file.size` | 文件大小（字节） | `1024` |
| `file.destination` | 文件保存路径 | `'static/upload'` |
| `file.filename` | 文件保存后的文件名 | `'1701234567890.jpg'` |
| `file.path` | 文件的完整路径 | `'static/upload/1701234567890.jpg'` |
| `file.buffer` | 文件内容（Buffer 类型） | `Buffer {...}` |

---

## 第三步：按日期创建文件夹（express_cms 的写法）

**本项目 tools.js 中的完整写法：**

```javascript
const multer = require('multer')
const path = require('path')
const sd = require('silly-datetime')
const mkdirp = require('mkdirp')

function multerUpload() {
    var storage = multer.diskStorage({
        destination: async (req, file, cb) => {
            // 1. 获取当前日期，格式：20200703
            let day = sd.format(new Date(), 'YYYYMMDD')
            // 2. 拼接目录路径：static/upload/20200703
            let dir = path.join('static/upload', day)
            // 3. 异步创建目录（如果目录不存在的话）
            await mkdirp(dir)
            // 4. 告诉 multer 文件存到这个目录
            cb(null, dir)
        },
        // 修改上传后的文件名
        filename: (req, file, cb) => {
            // 1. 获取文件后缀名
            let extname = path.extname(file.originalname)
            // 2. 用时间戳 + 后缀名作为文件名（避免重复）
            cb(null, Date.now() + extname)
        }
    })

    var upload = multer({ storage: storage })
    return upload
}
```

**白话：** 用户上传文件时，程序会：
1. 先拿到当前日期（比如 `20200703`）
2. 创建目录 `static/upload/20200703`（如果不存在）
3. 把文件保存到这个目录里
4. 文件名用时间戳 + 原来的后缀（比如 `1593420386959.jpg`），避免文件名冲突

| 方法 | 作用 | 示例 |
|------|------|------|
| `path.join()` | 拼接路径（自动处理 `/` 和 `\`） | `path.join('static/upload', '20200703')` → `'static/upload/20200703'` |
| `path.extname()` | 获取文件后缀名 | `path.extname('照片.jpg')` → `'.jpg'` |
| `sd.format()` | 格式化日期（silly-datetime 库） | `sd.format(new Date(), 'YYYYMMDD')` → `'20200703'` |
| `mkdirp()` | 异步创建目录（包括多级目录） | `await mkdirp('static/upload/20200703')` |
| `Date.now()` | 获取当前时间戳（毫秒） | `1593420386959` |

**silly-datetime 日期格式：**

| 格式符 | 说明 | 示例 |
|--------|------|------|
| `YYYY` | 4 位年份 | `2020` |
| `MM` | 2 位月份 | `07` |
| `DD` | 2 位日期 | `03` |
| `HH` | 24 小时制小时 | `14` |
| `mm` | 分钟 | `30` |
| `ss` | 秒 | `45` |

---

## 第四步：simple-shop-admin 的上传配置（更完善）

**simple-shop-admin server.js 中的写法：**

```javascript
const multer = require('multer')
const crypto = require('crypto')
const path = require('path')
const fs = require('fs')

const uploadDir = path.join(__dirname, 'public', 'uploads')
fs.mkdirSync(uploadDir, { recursive: true })  // 同步创建目录

const upload = multer({
    storage: multer.diskStorage({
        destination: (req, file, cb) => cb(null, uploadDir),
        filename: (req, file, cb) => {
            // 文件名格式：时间戳-随机字符串.后缀
            const name = Date.now() + '-' +
                crypto.randomBytes(4).toString('hex') +
                path.extname(file.originalname)
            cb(null, name)
        },
    }),
    limits: { fileSize: 5 * 1024 * 1024 },  // 限制最大 5MB
    fileFilter: (req, file, cb) => {
        // 只允许上传图片
        if (file.mimetype.startsWith('image/')) {
            cb(null, true)   // 通过
        } else {
            cb(new Error('只能上传图片'))  // 拒绝
        }
    },
})
```

**白话：** 这个配置比 express_cms 更完善：
1. 文件存到 `public/uploads` 目录
2. 文件名用 `时间戳-随机字符串.后缀` 格式，更不容易重复
3. 限制文件大小为 5MB，防止用户上传超大文件
4. `fileFilter` 过滤文件类型，只允许上传图片

| 配置项 | 作用 | 示例 |
|--------|------|------|
| `limits.fileSize` | 限制文件大小（字节） | `5 * 1024 * 1024` = 5MB |
| `fileFilter` | 文件过滤函数 | 只允许图片 |
| `crypto.randomBytes(4)` | 生成随机字节 | `Buffer{...}` |
| `.toString('hex')` | 转成十六进制字符串 | `'a3f2b1c4'` |
| `fs.mkdirSync(path, { recursive: true })` | 同步创建目录（包括多级） | `fs.mkdirSync('./uploads', { recursive: true })` |

---

## 第五步：使用上传中间件（三种方式）

### 方式一：single() — 单文件上传

```javascript
// 在路由中使用
router.post('/upload', tools.multer().single('pic'), (req, res) => {
    console.log(req.file)  // 上传的文件信息
    res.send({ message: '上传成功', file: req.file })
})
```

**白话：** `single('pic')` 表示只上传一个文件，表单中 file input 的 name 属性必须是 `pic`。

| 属性 | 说明 | 示例 |
|------|------|------|
| `req.file` | 上传的文件信息 | `{ fieldname: 'pic', originalname: '照片.jpg', ... }` |
| `req.file.path` | 文件的保存路径 | `'static/upload/20200703/1593420386959.jpg'` |
| `req.file.filename` | 文件的文件名 | `'1593420386959.jpg'` |

**对应的 HTML 表单：**

```html
<form action="/upload" method="post" enctype="multipart/form-data">
    <input type="file" name="pic">
    <button type="submit">上传</button>
</form>
```

> **注意：** 表单必须加 `enctype="multipart/form-data"`，否则文件传不过去！

---

### 方式二：array() — 多文件上传（不限数量）

```javascript
// 上传多个文件，不限数量
router.post('/upload', tools.multer().array('pics', 10), (req, res) => {
    console.log(req.files)  // 所有上传的文件数组
    res.send({ message: '上传成功', files: req.files })
})
```

| 参数 | 说明 |
|------|------|
| `'pics'` | 表单中 file input 的 name 属性（可以是多个同名 input） |
| `10` | （可选）最多上传多少个文件 |

**返回：** `req.files` 是一个数组，包含所有上传的文件。

**对应的 HTML 表单：**

```html
<form action="/upload" method="post" enctype="multipart/form-data">
    <input type="file" name="pics" multiple>
    <button type="submit">上传</button>
</form>
```

> `multiple` 属性允许一次选择多个文件。

---

### 方式三：fields() — 多个不同字段上传（本项目 user.js 使用）

**本项目 express_cms routes/admin/user.js 中的写法：**

```javascript
// 上传两个不同字段的文件
let cpUpload = tools.multer().fields([
    { name: 'pic1', maxCount: 1 },   // pic1 字段，最多 1 个文件
    { name: 'pic2', maxCount: 1 }    // pic2 字段，最多 1 个文件
])

router.post('/upload', cpUpload, (req, res) => {
    console.log(req.body)    // 表单中的其他字段
    console.log(req.files)   // 上传的文件
    res.send({
        body: req.body,
        files: req.files
    })
})
```

**白话：** `fields()` 可以指定多个不同名称的 file input，每个可以有独立的数量限制。

**返回：** `req.files` 是一个对象，key 是字段名，value 是文件数组：

```javascript
{
    pic1: [ { fieldname: 'pic1', originalname: '照片1.jpg', ... } ],
    pic2: [ { fieldname: 'pic2', originalname: '照片2.jpg', ... } ]
}
```

**对应的 HTML 表单：**

```html
<form action="/upload" method="post" enctype="multipart/form-data">
    <input type="file" name="pic1">
    <input type="file" name="pic2">
    <input type="text" name="title">
    <button type="submit">上传</button>
</form>
```

---

## 第六步：上传后拿到数据（req.body + req.file）

### 单文件上传

```javascript
router.post('/upload', upload.single('pic'), (req, res) => {
    console.log(req.body)    // 表单中其他字段（文本数据）
    console.log(req.file)    // 上传的文件信息
    res.json({
        body: req.body,
        file: req.file
    })
})
```

### 多文件上传

```javascript
router.post('/upload', upload.array('pics'), (req, res) => {
    console.log(req.body)    // 表单中其他字段
    console.log(req.files)   // 所有上传的文件数组
    res.json({
        body: req.body,
        files: req.files
    })
})
```

| 属性 | 单文件 | 多文件 |
|------|--------|--------|
| `req.body` | 表单中的其他字段 | 表单中的其他字段 |
| `req.file` | 上传的文件对象 | — |
| `req.files` | — | 上传的文件数组 |

---

## 第七步：简单-shop-admin 中的完整上传流程

```javascript
// 1. 创建上传中间件
const upload = multer({
    storage: multer.diskStorage({
        destination: (req, file, cb) => cb(null, uploadDir),
        filename: (req, file, cb) => {
            const name = Date.now() + '-' +
                crypto.randomBytes(4).toString('hex') +
                path.extname(file.originalname)
            cb(null, name)
        },
    }),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (file.mimetype.startsWith('image/')) cb(null, true)
        else cb(new Error('只能上传图片'))
    },
})

// 2. 创建商品时上传封面图
productRouter.post('/', upload.single('image'), wrap(async (req, res) => {
    const { name, category, price, stock, description } = req.body

    const product = await Product.create({
        name: name.trim(),
        category: category || '未分类',
        price: Number(price) || 0,
        stock: Number(stock) || 0,
        description: description || '',
        image: req.file ? `/uploads/${req.file.filename}` : '',  // 如果有图片，存路径
        onSale: req.body.onSale !== 'false',
    })
    res.json(product)
}))

// 3. 更新商品时可选上传新图片
productRouter.put('/:id', upload.single('image'), wrap(async (req, res) => {
    const data = {
        name: req.body.name,
        category: req.body.category || '未分类',
        price: Number(req.body.price) || 0,
        stock: Number(req.body.stock) || 0,
        description: req.body.description || '',
        onSale: req.body.onSale !== 'false',
    }
    if (req.file) data.image = `/uploads/${req.file.filename}`      // 换了新图片
    else if (req.body.image) data.image = req.body.image            // 没换图，保留原图
    const product = await Product.findByIdAndUpdate(req.params.id, data, { new: true })
    res.json(product)
}))
```

**白话：** 上传流程分三步：
1. 配置 `multer`（存哪、叫什么名字、限制大小、过滤类型）
2. 创建商品时，上传封面图（`upload.single('image')`），把图片路径存到数据库
3. 更新商品时，可选上传新图片（有就换，没有就保留原图）

---

## 第八步：静态文件服务（让上传的图片能访问）

```javascript
app.use(express.static(path.join(__dirname, 'public')))
```

**白话：** 把 `public` 目录变成静态资源目录，用户上传的图片放在 `public/uploads` 里，浏览器就能通过 URL 访问了。

比如图片保存在 `public/uploads/1701234567890.jpg`，浏览器访问：
```
http://localhost:3000/uploads/1701234567890.jpg
```

---

## Multer 方法速查表

| 方法 | 作用 | 返回 | 示例 |
|------|------|------|------|
| `multer(options)` | 创建上传实例 | upload 对象 | `multer({ storage: ... })` |
| `upload.single('字段名')` | 单文件上传中间件 | — | `upload.single('pic')` |
| `upload.array('字段名', 最大数量)` | 多文件上传中间件 | — | `upload.array('pics', 10)` |
| `upload.fields([{name, maxCount}])` | 多字段上传中间件 | — | `upload.fields([{name:'pic1', maxCount:1}])` |

| storage 配置 | 作用 | 示例 |
|-------------|------|------|
| `multer.diskStorage()` | 文件存到磁盘 | `multer.diskStorage({ destination, filename })` |
| `multer.memoryStorage()` | 文件存到内存 | `multer.memoryStorage()` |
| `destination` | 文件保存的文件夹 | `(req, file, cb) => cb(null, 'uploads')` |
| `filename` | 文件的保存名称 | `(req, file, cb) => cb(null, Date.now() + '.jpg')` |

| 配置项 | 作用 | 示例 |
|--------|------|------|
| `limits.fileSize` | 限制文件大小 | `5 * 1024 * 1024`（5MB） |
| `fileFilter` | 文件过滤函数 | `(req, file, cb) => { if (...) cb(null, true) }` |

| req 属性 | 说明 | 单文件 | 多文件 |
|----------|------|--------|--------|
| `req.body` | 表单中的其他字段 | ✅ | ✅ |
| `req.file` | 上传的文件信息 | ✅ | — |
| `req.files` | 上传的文件数组 | — | ✅ |

| path 方法 | 作用 | 示例 |
|-----------|------|------|
| `path.join()` | 拼接路径 | `path.join('static', 'upload')` |
| `path.extname()` | 获取文件后缀 | `path.extname('test.jpg')` → `.jpg` |
| `path.dirname()` | 获取目录名 | `path.dirname('/uploads/test.jpg')` → `/uploads` |
| `path.basename()` | 获取文件名 | `path.basename('/uploads/test.jpg')` → `test.jpg` |

| crypto 方法 | 作用 | 示例 |
|-------------|------|------|
| `crypto.randomBytes(n)` | 生成随机字节 | `crypto.randomBytes(4)` → `Buffer` |
| `.toString('hex')` | 转成十六进制字符串 | `'a3f2b1c4'` |

---

> **考试重点：**
> 1. `enctype="multipart/form-data"` 表单必须加这个属性
> 2. `single()` 单文件、`array()` 多文件、`fields()` 多字段
> 3. `req.file`（单文件）和 `req.files`（多文件）
> 4. `destination` 和 `filename` 回调函数
> 5. `path.extname()` 获取后缀、`Date.now()` 时间戳重命名
> 6. `limits.fileSize` 限制文件大小
> 7. `fileFilter` 过滤文件类型
> 8. `express.static()` 提供静态文件服务
