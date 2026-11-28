// mjs————>没有require 使用import导入
import {conn} from "./ab.mjs" // 导入mysql连接池

// 导入http 模块
import http from "node:http"

// 导入fs模块
import fs from 'node:fs'

// 导入 path 模块
import path from 'node:path'

// 设定端口
const port = 3100
// 设定根目录
const public_dir = path.join(import.meta.dirname, 'public')

// 声明变量——MIME(邮件)————>http原生必须写，后学学框架-express，可以忽略
const MIME = {
    /* .后缀 : 类型——————>主要用于后续判断*/
    '.html': 'text/html; charset=UTF-8',
    '.css': 'text/css; charset=UTF-8',
    '.js': 'text/javascript; charset=UTF-8',
    '.json': 'application/json; charset=UTF-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
}

// 写表格查询命令
async function ab() {
    try {
        // 功能一：查询表格
        const [rows] = await conn.query("SELECT * FROM students;")
        await fs.promises.writeFile(path.join(public_dir,'table.json'), JSON.stringify(rows, null, 2), 'utf8')
        console.log(rows)
    } catch (err) {
        console.log(err.message)
    } finally {
        conn.end()
    }
}

ab()
// 搭建服务器
let Server = http.createServer()
try {
    Server.on('request', async (req, res) => {
        const url = new URL(req.url, 'http://localhost')
        const pathname = decodeURIComponent(url.pathname)

        // 接口/路由：GET api/students
        http.get('api/students')
    })
} catch (err) {
    console.log(err.message)
}

Server.listen(port, () => {
    console.log('监听开始：http://localhost:' + port)
})


