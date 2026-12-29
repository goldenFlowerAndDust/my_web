// 阶段六已经把「前端怎么拿后端数据」跑通了：GET + url 查表 → 回 HTML 或 JSON → fetch 取走渲染。
// 阶段七补上反方向那一半：「前端怎么把数据送进后端」，也就是 POST 与请求体。
// 本文件只写理解与步骤（和前几阶段一样），代码自己敲，另存为 阶段七-代码.mjs。

// ============================================================
// 阶段七：POST 与请求体 —— 从「读」走向「写」
// ============================================================

// 【1】从哪份起步？
// 把 ../阶段六/阶段六-代码2.mjs 复制一份到 本文件夹/阶段七-代码.mjs，端口换成 8003。
// 现有三张表（Routing / route_judge / API）和 setHtmlFile(filename, root) 都保留不动，
// 但开头第一行要改成：const Root_Directory = path.join(import.meta.dirname, '..')
// （因为共享的「路由前端脚本/」和「json/」在上一层，不在本文件夹里）。
// 本阶段只往回调里加「POST 分支」和「405 分支」。

// 【2】先分清 GET 和 POST 的数据分别放在哪
//   - GET：参数贴在 URL 后面，比如 /api/items?id=1，req.url 里就能看到，请求体是空的。
//   - POST：数据放在「请求体」里，req.url 只有路径，数据不在 url 上。
// 所以阶段六只用 req.url 查表就够了；阶段七要读请求体，得另外收数据。
// 这一步就是所有「登录 / 注册 / 提交表单」的底层模型：收数据 → 处理 → 重定向回首页。

// 【3】第 1 步：把请求体收齐（关键：它是分块到达的）
// Node 的 req 是一个可读流，POST 的数据不会一次给全，而是一块一块来：
//   ① req.on('data', chunk => { ... })  —— 每来一块就拼到字符串里（chunk 是 Buffer，拼字符串时会自动转）
//   ② req.on('end', () => { ... })      —— 所有块到齐了，才做后面的解析和响应
// 因为这两个是事件回调、不是 await，最干净的做法是把它包成一个返回 Promise 的函数，
// 例如 readBody(req)：在 'end' 时 resolve(拼好的字符串)，在 'error' 时 reject。
// 然后回调里 const body = await readBody(req)，就能像读文件一样顺下来写。
// 提醒：一定要等 'end' 再解析，别在 'data' 里就急着处理——那时数据还没收全。

// 【4】第 2 步：解析请求体，看前端用什么格式发
// 常见两种，取决于请求头 Content-Type：
//   ① application/x-www-form-urlencoded —— HTML <form method="post"> 的默认格式，
//      内容形如 name=新华字典&price=20，用 new URLSearchParams(body) 解析，
//      再 .get('name')、.get('price') 取值（和 Python 的 dict 取值很像）。
//   ② application/json —— fetch 带 JSON.stringify 发过来的格式，
//      内容形如 {"name":"新华字典","price":20}，用 JSON.parse(body) 解析成对象。
// 建议先用原生表单测通第 ① 种，再顺手试第 ② 种，两种都认识最稳。

// 【5】第 3 步：处理 + 回 302 重定向
// 收到数据后先做一次简单判断（比如必填字段空不空），再决定响应：
//   - 成功：res.writeHead(302, { Location: '/' }) → res.end() → return
//     浏览器收到 302 会自动再发一次 GET /，于是回到首页，终端能看到「POST → 302 → 第二次 GET」。
//   - 失败：留在原处给提示，回 400 或 200 + 一段提示文字，同样 end 后 return。
// 回扣阶段三铁律：先算结果再写响应头；res.end() 只结束 HTTP 响应，不结束 JS 函数，必须 return。
// 注意：这次的 302 是「处理成功后让浏览器回首页」，和阶段三 route_judge 的「跳转表」是同一条规则，
// 只是这次的目标不是查表得来的，而是处理完决定的。

// 【6】第 4 步：非 GET / 非 POST 回 405
// 在 if (method === 'GET') / else if (method === 'POST') 之后补一个 else：
//   res.writeHead(405, { Allow: 'GET, POST', 'Content-Type': 'text/plain;charset=utf-8' })
//   res.end('405 Method Not Allowed') → return
// 405 = 方法不被允许，Allow 响应头告诉对方这个接口支持哪些方法。

// 【7】前端怎么测（两种都试一次，体感最清楚）
//   ① 原生表单：在某个页面放 <form method="post" action="/api/items"> 加几个 <input name="..."> 和一个提交按钮；
//      提交后浏览器整页导航，能看到地址栏变化与 302 回首页。
//   ② fetch 发 POST：fetch('/api/items', { method: 'POST', headers: {'Content-Type': 'application/json'},
//      body: JSON.stringify({ name: '...', price: '...' }) })，不刷新页面。
// 记住阶段五的教训：同一个 Response 的 body 只能读一次，别 text() 之后又 json()。

// 【8】过关标准
// ① 终端能看到 POST 的请求体内容，以及随后 302 触发的第二次 GET /。
// ② 能说清：GET 的参数在 URL 上，POST 的数据在请求体里；请求体是分块到达的，要等 'end'。
// ③ 能解释 URLSearchParams 与 JSON.parse 分别对应哪种 Content-Type。
// ④ 发一个 PUT / DELETE 请求，能得到 405 + Allow 响应头。

// 【9】下一步预告
// 阶段八迁移到 Express：你手写的 req.on('data') + req.on('end') + 解析，
// 在 Express 里就是一行 app.use(express.urlencoded()) / express.json()；
// 你手写的 if (method === 'GET') + 查表，就是 app.get() / app.post()；
// 你那一串「拦下或放行」的 return，就是中间件 (req, res, next)。
// 到那时再把静态 JSON 换成 Mongoose 的 find() / create()，表单 + 表格操控数据库就闭环了。
