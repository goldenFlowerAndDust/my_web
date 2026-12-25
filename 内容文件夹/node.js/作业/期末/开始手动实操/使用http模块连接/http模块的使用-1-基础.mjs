// 引入HTTP、path 模块
import http from 'node:http'
import path from 'node:path'
import fs from 'node:fs/promises'

// 创建服务器
const server = http.createServer()

// 监听请求事件
/* server.on('request', async (req, res) => { // req: 请求对象，res: 响应对象 request——>用户发出请求 response——>服务器响应请求
    // req: 请求对象，包含了客户端的请求信息
    // 获取请求路径 
    const url = req.url
    // 获取请求方法
    const method = req.method

    // 判断请求方法
    if (method === 'GET') {
        // 处理GET请求
        // GET请求一般用于获取资源，浏览器地址栏输入网址就是GET请求

        // 

    } else if (method === 'POST') {
        // 处理POST请求
    }
}
) */

// 先写简单的响应
server.on('request', async (req, res) => {
    // 获取需要返回的html文件的路径
    const filePath = path.join(import.meta.dirname, 'index.html')

    try {
        // 目前：读取index.html内容，返回，已设置html渲染，返回并跳转到index.html页面——下一步
        const data = await fs.readFile(filePath, 'utf-8')
        // 设置响应头——注意响应头需要在：抛出异常之后，不然会报错：因为响应头一旦发出去，就不能再修改了
        res.writeHead(200, {
            'Content-Type': 'text/html;charset=utf-8'
        })
        res.end(data)
    } catch (err) {
        res.writeHead(400, {
            'Content-Type': 'text/html;charset=utf-8'
        })
        res.end(`<h1 style="color: red;">400 Bad Request</h1>,${err.message}`)
    }
})

// 监听端口号
server.listen(4500, () => {
    console.log(`服务器启动成功: http://localhost:${server.address().port}`)
})
