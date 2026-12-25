// 导入http、path、fs模块
import http from 'node:http'
import path from 'node:path'
import fs from 'node:fs/promises'

// 【修正1】删掉了 promise_exists 的引入：
//   原路径 '../自建工具箱/judged_path.mjs' 是相对『AI写的/』算的，指不到真实位置；
//   且本版用 try/catch 兜底，根本没用到这个工具函数，直接移除最干净。

const server = http.createServer()

// 【修正2】ROOT_DIR 加了一层 '..'：
//   本文件在『使用http模块连接/AI写的/』里，'路由练习' 在上一级『使用http模块连接/路由练习』。
//   原来写 import.meta.dirname + '路由练习' 会找『AI写的/路由练习』，找不到，必然 404。
const ROOT_DIR = path.join(import.meta.dirname, '..', '路由练习')

// 【修正3】路由表改回页面路由 '/about'、'/study'：
//   原来写 '/api/about'、'/api/study'，但下面 302 跳转的目标是 '/about'、'/study'，
//   跳过去查不到表，会继续 404，等于白跳。
const routes = {
    '/': 'index.html',
    '/about': 'about.html',
    '/study': 'study.html'
}

// 配置路由路径函数
function routes_path(ROOT_DIR, route) {
    return path.join(ROOT_DIR, routes[route])
}

server.on('request', async (req, res) => {
    const { url, method } = req
    console.log('收到请求:', method, url)   // 【修正5】加日志，方便看到 302 后的第二次请求

    // ① 跳转路由：放在查表前，纯后端完成跳转
    const redirectMap = {
        '/go-about': '/about',
        '/go-study': '/study'
    }
    if (redirectMap[url]) {
        res.writeHead(302, { Location: redirectMap[url] })
        res.end()
        return
    }

    // ② 页面路由：查表 → 读文件 → 返回
    if (method === 'GET') {
        if (!routes[url]) {
            res.writeHead(404, { 'Content-Type': 'text/html;charset=utf-8' })
            res.end('<h1 style="color:red">404 页面不存在</h1><a href="/">回首页</a>')
            return
        }

        const url_path = routes_path(ROOT_DIR, url)
        try {
            const data = await fs.readFile(url_path, 'utf-8')
            res.writeHead(200, { 'Content-Type': 'text/html;charset=utf-8' })
            res.end(data)
        } catch {
            res.writeHead(404, { 'Content-Type': 'text/html;charset=utf-8' })
            res.end('<h1 style="color:red">文件丢失或不存在</h1>')
        }
    } else {
        res.writeHead(405, { 'Content-Type': 'text/plain;charset=utf-8' })
        res.end('405 Method Not Allowed')
    }
})

// 【修正4】补上 server.listen：原文件末尾没有这一句，服务器压根没启动。
//   端口改回 3500（旧的 3500 进程已关闭，改用本文件）。
server.listen(3500, () => {
    console.log(`服务器已经开启: http://localhost:${server.address().port}`)
})
