// 导入http、path、fs模块
import http from 'node:http'
import path from 'node:path'
import fs from 'node:fs/promises'

// 引入自己的工具箱
import { promise_exists } from '../自建工具箱/judged_path.mjs' // 命名导入要加{}

const server = http.createServer()

// 设置响应根目录（提到回调外面，不用每次请求都算一遍）
const ROOT_DIR = path.join(import.meta.dirname, '路由练习')

// 设置路由表
const routes = {
    '/': 'index.html',
    '/api/about': 'about.html',
    '/api/study': 'study.html'
}

// 配置路由路径函数
function routes_path(ROOT_DIR, route) {
    return path.join(ROOT_DIR, routes[route])
}


// 开始事件监听
server.on('request', async (req, res) => {
    // 获取url
    const url = req.url

    // 获取请求方式
    const method = req.method




    // 判断请求方式
    if (method === 'GET') {
        // 先查表：没登记的路由直接 404，不再去拼路径
        if (!routes[url]) {
            res.writeHead(404, { 'Content-Type': 'text/html;charset=utf-8' })
            res.end('<h1 style="color:red">404 页面不存在</h1><a href="/">回首页</a>')
            return
        }
        // 拼接地址
        const url_path = routes_path(ROOT_DIR, url)
        // 写判断路由函数
        async function judge_url(req_url) {
            if (url === req_url && await promise_exists(url_path)) {
                // // 读取文件
                // const data = await fs.readFile(url_path, 'utf-8')
                // 写响应头
                res.writeHead(302, {
                    'location': `req_url`
                })

                // res.end(data)
                res.end()
                return true
            } else {
                res.writeHead(404, {
                    "content-type": 'text/html;charset=utf-8'
                })

                res.end('<h1 style="color:red">文件丢失或不存在</h1')
                return true
            }
        }
        // 写路由
        if (await judge_url(url)) {
            console.log('请求处理完成')
        }

    } else {
        res.writeHead(405, {
            "content-type": 'text/html;charset=utf-8'
        })

        res.end('<h1 style="color:red">不是GET请求</h1')
    }
})

server.listen(3500, () => {
    console.log('服务器已经开启:http://localhost:3500')
})