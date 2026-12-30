// 阶段一到七，你已经把原生 node:http 的整套机制亲手敲了一遍：
// 响应头只能写一次、end 后要 return、三张表、302 两步、POST 分块收 body、404/405/500。
// 阶段八不学新业务，只做一件事：把这些手写逻辑迁移到 Express，看框架替你包了哪一层。
// 本文件只写理解与步骤（和前几阶段一样），代码自己敲，另存为 阶段八-代码.mjs。

// ============================================================
// 阶段八：迁移到 Express —— 一次学会「框架到底包了什么」
// ============================================================

// 【1】开工前：装 Express（本阶段第一次用第三方包）
// 在 阶段八/ 目录下开终端，依次执行：
//   npm init -y
//   npm install express
// 装完会多出 package.json、package-lock.json、node_modules（不用读，知道就行）。
// 你继续写 .mjs，用 import express from 'express' 即可，不需要给 package.json 加 "type": "module"。
// 提醒：别在 .mjs 里混 require，也别把后缀改成 .js 后又忘了加 "type": "module"。

// 【2】共享资源的位置（照旧从上一层取）
// 本文件在 第二次学习路由/阶段八/，共享的「路由前端脚本/」和「json/」在上一层：
//   const Root_Directory = path.join(import.meta.dirname, '..')
//   const route_Directory = path.join(Root_Directory, '路由前端脚本')
// 和阶段七完全一样，只是又深了一层目录，别忘了 '..'。

// 【3】第 1 步：逐条对照迁移（核心表，照着改就行）
// 把下面左列你手写过的东西，换成右列 Express 的写法：
//
//   ① const server = http.createServer() + server.listen(8003)
//      → const app = express() + app.listen(8004)
//      （端口换 8004，避开 8003 可能残留的旧进程）
//
//   ② server.on('request', async (req, res) => { if (method === 'GET') {...} })
//      → app.get('/路径', (req, res) => { ... })
//      Express 内部还是 http.createServer，只是按 method + 路径自动分发，
//      你不用再自己写 if (method === 'GET') 和查 Routing 表。
//
//   ③ route_judge 的 302 + Location: /about + res.end() + return
//      → app.get('/go-about', (req, res) => res.redirect('/about'))
//      一行顶四行，res.redirect 默认就是 302，内部自动写 Location 和 end。
//
//   ④ API 表 + setHtmlFile(API[url], Root_Directory) + writeHead(200, application/json)
//      → app.get('/api/about', (req, res) => res.json(数据对象))
//      注意：res.json 收的是 JS 对象，不是文件路径！不用再 readFile + JSON.stringify。
//      要先读 const obj = JSON.parse(await fs.readFile(...)) 再 res.json(obj)，
//      或者干脆直接 res.sendFile(绝对路径) 把文件发出去（Express 自动补 Content-Type）。
//
//   ⑤ Routing 表 + setHtmlFile(Routing[url], route_Directory) + writeHead(200, text/html)
//      → app.get('/', (req, res) => res.sendFile(path.join(route_Directory, 'index.html')))
//      app.get('/about', ...) 同理；或用 app.use(express.static(route_Directory)) 一行托管整个目录
//      （访问 /about 时会找 about.html，所以想让 /about 对应 about.html 仍建议显式 app.get）。
//
//   ⑥ POST 的 req.on('data') + req.on('end') + body += chunk + URLSearchParams / JSON.parse
//      → app.use(express.urlencoded())  // 解析表单 <form method="post">，结果挂到 req.body
//        app.use(express.json())        // 解析 fetch 发的 JSON，结果也挂到 req.body
//        app.post('/api/post', (req, res) => { console.log(req.body); ... })
//      这两行中间件，替你干完了昨晚一整晚排的「分块收齐 + 拼字符串 + 解析」。
//
//   ⑦ 404 兜底：if (!Routing[url]) { 404 + return }
//      → app.use((req, res) => res.status(404).send('404 Not Found'))（放所有路由最后）
//      没有匹配到任何路由就会流到这里，不用每张表都查一遍。
//
//   ⑧ 500 异常：try/catch + res.writeHead(500)
//      → 路由里 try/catch + res.status(500).send('服务器内部错误')，
//        或最后放一个错误中间件 (err, req, res, next) => res.status(500).send(...)
//        （四个参数，Express 靠参数个数认出它是错误处理中间件）。
//
//   ⑨ 405 + Allow 头
//      注意一个差异：Express 对「路径对、方法不对」默认会继续往下找，最后落到 404，
//      不会自动回 405。想要 405，可以在对应路径后补 app.all('/api/post', ...)
//      回 res.status(405).set('Allow', 'POST').send('405')。

// 【4】第 2 步：练中间件 —— 把你手写的「拦下或放行」认出来
// 在 app.listen 之前加一个最简单的日志中间件：
//   app.use((req, res, next) => {
//     console.log(req.method, req.url)
//     next()      // 放行：交给下一个中间件或路由
//   })
// 对照阶段七：
//   - 不调 next() 也不回响应 → 请求挂死（和昨晚 POST /api/nothing 一样）
//   - 直接 res.send() / res.redirect() 不调 next() → 拦下，这就是「return」
//   - 调 next() → 放行，继续往下走
// 再试一次：把日志中间件放到所有路由之前，访问任意路径，终端都会先打一行 method + url。
// 这就是「请求进来先过一道加工」的全部秘密，不是新机制，是你已经会的判断换个写法。

// 【5】第 3 步：POST 走完整闭环（把阶段七最后一步补上）
// 用 app.post('/api/post', (req, res) => { ... })：
//   ① 从 req.body 里取字段（表单是 req.body.name，JSON 也是 req.body.name，解析都替你做了）
//   ② 做一次简单判断（比如字段为空就 res.status(400).send('参数缺失')）
//   ③ 成功 → res.redirect('/')（302 回首页）
// 浏览器打开 /about，控制台发一次 fetch('/api/post', { method:'POST', ... })，
// 看终端是否出现「POST → 302 → 第二次 GET /」这条链。

// 【6】过关标准
// ① 端口 8004 启动，访问 /、/about、/api/about、/go-about、/api/post(POST)、/notexist、PUT /about，
//    结果和阶段七一致（302 / 200 / 404 / 405 都对得上）。
// ② 日志中间件能打印每次请求，且能说清「调 next() 和不调」的差别。
// ③ 能对着自己手写的阶段七代码，逐条说出 app.get / res.json / res.redirect /
//    express.json / app.use 分别替你省了哪几行。
// ④ 能回答那句老问题：Express 和 node:http 是两套东西吗？（不是，Express 跑在 http 之上）

// 【7】下一步预告
// 阶段八收官后，就把 packdocut.json 这份静态数据换成 Mongoose：
//   Schema → Model → Model.find() 填表格 / Model.create() 接表单
// 你 MySQL 和 MongoDB 都已自学过，这一步只剩「把查询接到路由处理函数里」，
// 表单 + 表格操控数据库的完整闭环就成立了。
