# Node.js `http` 模块：方法、属性、事件总览

> 读者：我自己  
> 项目：`D:\GitHub\my_web\内容文件夹\node.js\自学\http模块自学`  
> 用途：把 `http` 模块常用类、方法、属性、事件集中到一张表，重点讲清 `res.writeHead()` 的几种写法。  
> 相关：  
> - `抓取.js` 的代码评判：[抓取.js-代码评判.md](抓取.js-代码评判.md)  
> - 示例代码：[抓取.js](抓取.js)

## 读法

- 第 1～3 章：先看服务端/客户端全景和模块顶层 API。
- 第 4～6 章：`Server`、`req`、`res`，最常用。
- 第 7～8 章：客户端请求和 `Agent`。
- 第 9～12 章：状态码、响应头、示例、速查。

> 说明：这里列的是 Node.js 公开的常用 API，不包含内部实现、已废弃 API 和所有实验性选项。不同 Node 版本可能有少量差异。

---

## 1. 一句话理解

```text
http.createServer() → Server
  request 事件 → req (IncomingMessage) + res (ServerResponse)
  res.writeHead() → 写状态码 + 响应头
  res.write()/res.end() → 写响应体

http.request()/http.get() → ClientRequest
  response 事件 → res (IncomingMessage)
```

服务端：

```text
浏览器/客户端 → HTTP 请求 → req
                            ↓
                       res 写响应
                            ↓
浏览器/客户端 ← HTTP 响应 ← res.end()
```

客户端：

```text
http.request() → ClientRequest → 服务器
                     ↓
                response → IncomingMessage → data/end
```

---

## 2. 模块顶层 API

```js
const http = require('node:http')
// 或
import http from 'node:http'
```

| API | 作用 |
|---|---|
| `http.createServer([options][, requestListener])` | 创建 HTTP 服务器 |
| `http.request(options[, callback])` | 创建客户端请求，需 `end()` |
| `http.get(options[, callback])` | 创建 GET 请求，自动 `end()` |
| `http.Server` | 服务器类 |
| `http.IncomingMessage` | 请求/响应报文类 |
| `http.ServerResponse` | 服务端响应类 |
| `http.ClientRequest` | 客户端请求类 |
| `http.Agent` | 连接池/连接复用 |
| `http.globalAgent` | 全局 Agent |
| `http.METHODS` | 支持的 HTTP 方法数组 |
| `http.STATUS_CODES` | 状态码 → 原因短语 |
| `http.maxHeaderSize` | 最大请求头大小 |
| `http.validateHeaderName(name)` | 校验头名 |
| `http.validateHeaderValue(name, value)` | 校验头值 |
| `http.setMaxIdleHTTPParsers(n)` | 设置空闲解析器数量（较新版本） |

---

## 3. `http.Server`

### 3.1 创建

```js
const server = http.createServer((req, res) => {
  res.end('hello')
})
```

等价于：

```js
const server = http.createServer()
server.on('request', (req, res) => {
  res.end('hello')
})
```

推荐把 handler 直接传给 `createServer`，意图更清楚。

### 3.2 方法

| 方法 | 作用 |
|---|---|
| `server.listen(port[, host][, backlog][, callback])` | 监听端口 |
| `server.close([callback])` | 停止接收新连接 |
| `server.closeAllConnections()` | 关闭所有连接（较新版本） |
| `server.closeIdleConnections()` | 关闭空闲连接（较新版本） |
| `server.address()` | 返回监听地址/端口，未监听为 `null` |
| `server.getConnections(callback)` | 获取当前连接数 |
| `server.setTimeout(msecs[, callback])` | 设置 socket 超时 |
| `server.ref()` / `server.unref()` | 是否保持事件循环 |
| `server[Symbol.asyncDispose]()` | 异步释放（新版本） |

### 3.3 属性

| 属性 | 作用 |
|---|---|
| `server.listening` | 是否正在监听 |
| `server.maxHeadersCount` | 最大请求头数量 |
| `server.timeout` | socket 超时毫秒 |
| `server.headersTimeout` | 请求头超时 |
| `server.requestTimeout` | 整个请求超时 |
| `server.keepAliveTimeout` | keep-alive 超时 |
| `server.maxRequestsPerSocket` | 单 socket 最大请求数 |
| `server.connections` | 当前连接数（部分版本） |
| `server.maxConnections` | 最大连接数 |

### 3.4 事件

| 事件 | 触发 |
|---|---|
| `'request'` | 收到请求，`(req, res)` |
| `'listening'` | `listen()` 成功 |
| `'connection'` | 新 TCP 连接，`(socket)` |
| `'close'` | 服务器关闭 |
| `'error'` | 服务器错误，如端口占用 |
| `'clientError'` | 客户端协议错误，`(err, socket)` |
| `'upgrade'` | Upgrade 请求 |
| `'connect'` | CONNECT 请求 |
| `'checkContinue'` | Expect: 100-continue |
| `'checkExpectation'` | 其他 Expect |
| `'dropRequest'` | 请求被丢弃（较新版本） |

最小错误处理：

```js
server.on('error', (err) => {
  console.error('server error:', err)
})
```

端口占用：

```text
EADDRINUSE: address already in use :::3000
```

---

## 4. `IncomingMessage`（`req` / 客户端 `res`）

服务端的 `req` 和客户端的响应 `res` 都是 `IncomingMessage`。

### 4.1 属性

| 属性 | 作用 |
|---|---|
| `req.method` | 请求方法：GET/POST/... |
| `req.url` | 请求路径，含查询字符串 |
| `req.headers` | 请求头对象，键小写 |
| `req.rawHeaders` | 原始头数组 `[name, value, ...]` |
| `req.httpVersion` | `'1.1'` |
| `req.httpVersionMajor` / `Minor` | 版本号数字 |
| `req.socket` | 底层 socket |
| `req.complete` | 请求是否完整接收 |
| `req.aborted` | 是否已中止 |
| `req.trailers` / `req.rawTrailers` | trailer 头 |
| `req.readable` | 是否可读 |
| `req.readableEnded` | 是否读完 |
| `req.statusCode` | 客户端响应用：状态码 |
| `req.statusMessage` | 客户端响应用：原因短语 |

### 4.2 方法

| 方法 | 作用 |
|---|---|
| `req.setTimeout(msecs[, callback])` | 设置超时 |
| `req.destroy([error])` | 销毁流 |
| `req.pause()` / `req.resume()` | 暂停/恢复 |
| `req.pipe(dest)` | 管道到可写流 |
| `req.read([size])` | 读取数据 |
| `req[Symbol.asyncIterator]()` | 异步迭代 |

### 4.3 读取请求体

```js
req.setEncoding('utf8')

let body = ''

req.on('data', (chunk) => {
  body += chunk
})

req.on('end', () => {
  console.log(body)
})
```

或 Buffer 拼接：

```js
const chunks = []

req.on('data', (chunk) => chunks.push(chunk))

req.on('end', () => {
  const body = Buffer.concat(chunks).toString('utf8')
})
```

注意：

- `chunk` 默认是 Buffer；
- `body += chunk` 会隐式转字符串；
- 多字节 UTF-8 被拆到两个 chunk 时，直接拼可能乱码；
- 更稳：`req.setEncoding('utf8')` 或 `Buffer.concat`；
- 一定要限制 body 大小，防止内存被打满。

---

## 5. `ServerResponse`（`res`）

### 5.1 属性

| 属性 | 作用 |
|---|---|
| `res.statusCode` | 状态码，默认 200 |
| `res.statusMessage` | 原因短语 |
| `res.headersSent` | 响应头是否已发送 |
| `res.writableEnded` | 是否已 `end()` |
| `res.finished` | 是否结束（旧属性） |
| `res.sendDate` | 是否自动发送 `Date` |
| `res.strictContentLength` | 是否严格校验 Content-Length |
| `res.req` | 对应的请求对象 |

### 5.2 方法总表

| 方法 | 作用 |
|---|---|
| `res.writeHead(statusCode[, statusMessage][, headers])` | 写状态码 + 响应头 |
| `res.setHeader(name, value)` | 设置单个响应头（暂存） |
| `res.appendHeader(name, value)` | 追加响应头（较新版本） |
| `res.getHeader(name)` | 读取已设置的头 |
| `res.getHeaders()` | 读取全部头 |
| `res.getHeaderNames()` | 所有头名 |
| `res.hasHeader(name)` | 是否有某个头 |
| `res.removeHeader(name)` | 删除头 |
| `res.write(chunk[, encoding][, callback])` | 写响应体 |
| `res.end([data][, encoding][, callback])` | 结束响应 |
| `res.flushHeaders()` | 立即发送已设置的头 |
| `res.addTrailers(headers)` | 添加 trailer |
| `res.setTimeout(msecs[, callback])` | 设置超时 |
| `res.writeContinue()` | 发送 100 Continue |
| `res.writeProcessing()` | 发送 102 Processing |
| `res.writeEarlyHints(link)` | 发送 103 Early Hints（较新版本） |

### 5.3 事件

| 事件 | 触发 |
|---|---|
| `'finish'` | 响应已交给系统 |
| `'close'` | 连接关闭 |
| `'drain'` | 可继续写 |
| `'error'` | 写入错误 |

---

## 6. `res.writeHead()` 详解

这是最容易混的地方。

### 6.1 四种签名

```js
res.writeHead(statusCode)
res.writeHead(statusCode, statusMessage)
res.writeHead(statusCode, headers)
res.writeHead(statusCode, statusMessage, headers)
```

例子：

```js
res.writeHead(200)
```

```js
res.writeHead(200, 'OK')
```

```js
res.writeHead(200, {
  'Content-Type': 'text/html; charset=utf-8',
})
```

```js
res.writeHead(200, 'OK', {
  'Content-Type': 'text/html; charset=utf-8',
})
```

### 6.2 headers 可以是对象或数组

对象：

```js
res.writeHead(200, {
  'Content-Type': 'text/html; charset=utf-8',
  'X-Test': 'hello',
})
```

数组（原始头，按 name/value 成对）：

```js
res.writeHead(200, [
  'Content-Type', 'text/html; charset=utf-8',
  'Set-Cookie', 'a=1',
  'Set-Cookie', 'b=2',
])
```

多个同名头用数组值：

```js
res.writeHead(200, {
  'Set-Cookie': ['a=1', 'b=2'],
})
```

### 6.3 状态码和原因短语

```js
res.writeHead(404, 'Not Found', {
  'Content-Type': 'text/plain; charset=utf-8',
})
```

- `statusCode`：数字；
- `statusMessage`：可省略，默认用标准原因；
- 不传 statusMessage 时不要占位写 `undefined`。

### 6.4 `writeHead` 和 `setHeader` 的区别

`setHeader` 是暂存：

```js
res.statusCode = 200
res.setHeader('Content-Type', 'text/html; charset=utf-8')
res.end('<h1>hello</h1>')
```

`writeHead` 是立即写头：

```js
res.writeHead(200, {
  'Content-Type': 'text/html; charset=utf-8',
})
res.end('<h1>hello</h1>')
```

如果先 `setHeader` 再 `writeHead`：

- 已设置的头会参与合并；
- 同名时 `writeHead` 传入的头优先；
- 不要两套混着写到自己也分不清。

推荐二选一：

```js
// 风格 A：writeHead
res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
res.end('ok')
```

```js
// 风格 B：statusCode + setHeader
res.statusCode = 200
res.setHeader('Content-Type', 'text/plain; charset=utf-8')
res.end('ok')
```

### 6.5 什么时候不能写

响应头一旦发送：

```js
res.writeHead(200)
res.writeHead(404) // 错
```

会报：

```text
ERR_HTTP_HEADERS_SENT
```

`res.write()` / `res.end()` 之后通常也不能再 `writeHead`。

判断：

```js
if (!res.headersSent) {
  res.writeHead(500)
}
```

### 6.6 不要手动乱设的头

Node 可能自动加：

- `Date`
- `Connection`
- `Transfer-Encoding: chunked`
- `Content-Length`（某些情况）

不要随便重复设置，尤其是：

- `Content-Length` 与实际 body 字节数不一致；
- `Transfer-Encoding` 与 `Content-Length` 同时出现；
- `Connection: keep-alive` 手动乱设。

### 6.7 Content-Type 与 charset

`writeHead` 不会自动给 `text/html` 加 `charset`。中文页面建议：

```js
res.writeHead(200, {
  'Content-Type': 'text/html; charset=utf-8',
})
```

JSON：

```js
const body = JSON.stringify({ ok: true })

res.writeHead(200, {
  'Content-Type': 'application/json; charset=utf-8',
  'Content-Length': Buffer.byteLength(body),
})

res.end(body)
```

### 6.8 最小模板

```js
const http = require('node:http')

const server = http.createServer((req, res) => {
  const body = '<h1>你好</h1>'

  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  })

  res.end(body)
})

server.listen(3000, () => {
  console.log('http://127.0.0.1:3000')
})
```

---

## 7. `res.write()` 与 `res.end()`

### 7.1 write

```js
res.write('<h1>')
res.write('hello')
res.write('</h1>')
res.end()
```

- 可多次调用；
- 返回 `false` 表示缓冲区满，应等 `'drain'`；
- 不要写完 `end()` 再写。

### 7.2 end

```js
res.end('hello')
```

```js
res.end()
```

```js
res.end(Buffer.from('hello'))
```

- 结束响应；
- 只能调用一次；
- 可以带最后一段 body；
- `write` + `end` 的内容会拼接。

### 7.3 推荐

简单响应直接用：

```js
res.end('<h1>你好</h1>')
```

需要分块/流式才用多次 `write`。

---

## 8. `http.request()` / `http.get()`

### 8.1 get

```js
const http = require('node:http')

http.get('http://example.com', (res) => {
  console.log(res.statusCode)
  console.log(res.headers)

  res.setEncoding('utf8')
  res.on('data', (chunk) => console.log(chunk))
  res.on('end', () => console.log('done'))
})
```

`http.get()` 会自动 `req.end()`。

### 8.2 request

```js
const req = http.request(
  {
    hostname: 'example.com',
    port: 80,
    path: '/',
    method: 'GET',
    headers: {
      'User-Agent': 'my-client',
    },
  },
  (res) => {
    console.log(res.statusCode)
  }
)

req.on('error', (err) => {
  console.error(err)
})

req.end()
```

`http.request()` 不会自动结束，必须 `req.end()`。

### 8.3 ClientRequest 方法

| 方法 | 作用 |
|---|---|
| `req.write(chunk[, encoding][, callback])` | 写请求体 |
| `req.end([data][, encoding][, callback])` | 结束请求 |
| `req.setHeader(name, value)` | 设置请求头 |
| `req.getHeader(name)` | 读取请求头 |
| `req.removeHeader(name)` | 删除请求头 |
| `req.flushHeaders()` | 立即发送头 |
| `req.setTimeout(msecs[, callback])` | 超时 |
| `req.destroy([error])` | 销毁请求 |
| `req.abort()` | 已废弃，改用 `destroy()` |
| `req.setNoDelay([noDelay])` | TCP Nagle |
| `req.setSocketKeepAlive([enable][, initialDelay])` | TCP keep-alive |

### 8.4 ClientRequest 事件

| 事件 | 触发 |
|---|---|
| `'response'` | 收到响应，`(res)` |
| `'socket'` | 分配 socket |
| `'connect'` | CONNECT 隧道 |
| `'upgrade'` | Upgrade |
| `'timeout'` | 超时 |
| `'error'` | 请求错误 |
| `'close'` | 请求关闭 |

### 8.5 常用 request options

| 选项 | 作用 |
|---|---|
| `protocol` | `'http:'` / `'https:'` |
| `hostname` / `host` | 主机名 |
| `port` | 端口 |
| `path` | 路径 + 查询字符串 |
| `method` | 请求方法 |
| `headers` | 请求头对象 |
| `auth` | `user:password` |
| `agent` | 使用的 Agent，`false` 表示不复用 |
| `timeout` | 超时毫秒 |
| `family` | IPv4/IPv6 |
| `lookup` | 自定义 DNS 解析 |
| `maxHeaderSize` | 最大响应头 |
| `insecureHTTPParser` | 宽松解析（不推荐） |
| `signal` | AbortSignal |

---

## 9. `http.Agent`

`Agent` 负责连接复用。

```js
const agent = new http.Agent({
  keepAlive: true,
  maxSockets: 10,
  maxFreeSockets: 5,
})

http.get({
  hostname: 'example.com',
  path: '/',
  agent,
}, (res) => {
  // ...
})
```

| 属性/方法 | 作用 |
|---|---|
| `agent.maxSockets` | 每主机最大 socket |
| `agent.maxFreeSockets` | 最大空闲 socket |
| `agent.keepAlive` | 是否复用 |
| `agent.keepAliveMsecs` | keep-alive 时间 |
| `agent.scheduling` | 调度策略 |
| `agent.requests` | 等待队列 |
| `agent.sockets` | 使用中的 socket |
| `agent.freeSockets` | 空闲 socket |
| `agent.destroy()` | 销毁所有 socket |

---

## 10. 状态码与响应头速查

### 10.1 常见状态码

| 码 | 短语 | 常用场景 |
|---|---|---|
| 200 | OK | 成功 |
| 201 | Created | 创建成功 |
| 204 | No Content | 成功但无 body |
| 301/302 | Moved Permanently/Found | 重定向 |
| 304 | Not Modified | 缓存 |
| 400 | Bad Request | 参数/请求体错误 |
| 401 | Unauthorized | 未登录 |
| 403 | Forbidden | 无权限 |
| 404 | Not Found | 路径不存在 |
| 405 | Method Not Allowed | 方法不允许 |
| 409 | Conflict | 冲突 |
| 413 | Payload Too Large | body 太大 |
| 415 | Unsupported Media Type | Content-Type 不支持 |
| 422 | Unprocessable Content | 校验失败 |
| 429 | Too Many Requests | 限流 |
| 500 | Internal Server Error | 服务端错误 |
| 502/503 | Bad Gateway/Service Unavailable | 上游/服务不可用 |

```js
console.log(http.STATUS_CODES[404]) // Not Found
```

### 10.2 常见 Content-Type

| 内容 | 值 |
|---|---|
| HTML | `text/html; charset=utf-8` |
| 纯文本 | `text/plain; charset=utf-8` |
| JSON | `application/json; charset=utf-8` |
| 表单 | `application/x-www-form-urlencoded` |
| 文件下载 | `application/octet-stream` |
| 表单文件 | `multipart/form-data; boundary=...` |

---

## 11. 速查卡

### 服务端最小

```js
const http = require('node:http')

const server = http.createServer((req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
  })
  res.end('<h1>hello</h1>')
})

server.listen(3000)
```

### 读请求体

```js
req.setEncoding('utf8')
let body = ''

req.on('data', (chunk) => {
  body += chunk
})

req.on('end', () => {
  console.log(body)
})
```

### 写响应头

```js
res.writeHead(200, 'OK', {
  'Content-Type': 'application/json; charset=utf-8',
})
```

### 只设状态和头

```js
res.statusCode = 404
res.setHeader('Content-Type', 'text/plain; charset=utf-8')
res.end('not found')
```

### 客户端 GET

```js
http.get('http://127.0.0.1:3000', (res) => {
  res.setEncoding('utf8')
  res.on('data', console.log)
})
```

### 客户端 POST

```js
const req = http.request({
  hostname: '127.0.0.1',
  port: 3000,
  path: '/',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
  },
}, (res) => {
  console.log(res.statusCode)
})

req.end(JSON.stringify({ name: 'Tom' }))
```

---

## 12. 一句话总结

> `http.createServer()` 建服务，`request` 事件给 `req`/`res`；`res.writeHead()` 一次性写状态码和响应头，`res.setHeader()` 是暂存一套；`write()`/`end()` 写 body；`http.request()` 建客户端请求，`response` 事件拿响应。

更新时间：2026-12-10
