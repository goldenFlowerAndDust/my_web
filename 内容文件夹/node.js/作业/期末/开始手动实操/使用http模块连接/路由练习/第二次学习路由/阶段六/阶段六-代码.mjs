// 首先导入http模块

import http from 'node:http'

// 导入 path 模块
import path from 'node:path'

// 导入 fs 模块
import fs from 'node:fs/promises'

// 先创建服务器对象
const server = http.createServer()

// 获取当前文件根目录
const Root_Directory = path.join(import.meta.dirname, '..')
// 获取路由文件根目录
const route_Directory = path.join(Root_Directory, '路由前端脚本')

// 路由表
const Routing = {
    '/': 'index.html',
    '/about': 'about.html',
    '/study': 'study.html',
    '/hobby': 'hobby.html',
}

//api表
const API = {
    '/api/about': './json/packdocut.json'
}

// 跳转表——第一次请求：输入对应的键，然后会回调给浏览器，location。返回对应的值。然后：浏览器会根据值，将url返回，进行第二次请求——也就是路由表
const route_judge = {
    '/go-about': '/about',
    '/go-study': '/study',
    '/go-hobby': '/hobby',
}
// 路由表就是将对应的：url 以及 需要返回的内容，进行匹配，可视化以及维护方便。当然可以不写，后续维护起来很困难

// 再写事件监听
server.on('request', async (req, res) => {
    // req ————> request 请求对象：涵盖：请求体、url地址（路由判断的就是它）、请求方式：POST、GET...
    // res ————> response 响应对象：涵盖：响应体、响应头....

    // 先获取：请求对象的url和请求方式：method
    const {method, url} = req
    // 判断请求方式
    if (method === 'GET') {
        // 通过写的路由表，匹配对应的回复 url 就是：路由表的键
        // 大部分逻辑一致，可以先封装成函数

        if (route_judge[url]) { // 如果有走下一步
            //先写跳转响应头-一般没有响应体
            res.writeHead(302, {location: route_judge[url]}) // 第二个参数要传对象
            res.end()
            return
        }

        if (API[url]) {
            res.writeHead(200, {'Content-Type': 'application/json; charset=utf-8'})
            const data = await fs.readFile(path.join(Root_Directory, API[url]), 'utf8')
            res.end(data)
            return
        }

        // 然后查表、判断，以及回复内容
        const {status, information} = await setHtmlFile(url)
        if (status === null) {
            // 再写响应头——第二次请求，所以并不是更改请求，导致报错，也是为什么，302要写在，200前面
            res.writeHead(404, {'content-Type': 'text/plain; charset=utf-8'})
            res.end(information)
            return
        }
        // 因为目前没有写路由，所以直接写响应即可
        res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'}) // plain——文本，不会渲染标签。utf-8编码，防止中文乱码
        res.end(information)

        // 到目前为止，后端关于路由的配置已经，完整了，试着运行下

    }

})

// 还记的阶段四：变量提升。直接写function name(){}，可以先调用后定义
async function setHtmlFile(url) {
    try {
        const filename = Routing[url] // 获取登录信息
        // 读取文件
        const txt = await fs.readFile(path.join(route_Directory, filename), 'utf-8')
        // 导出结果
        return {'status': true, 'information': txt}
    } catch (err) {
        console.log(err.message)
        return {'status': null, 'information': err.message}
    }
}

// 然后开始监听端口
server.listen(8002, () => {
    console.log('服务器已经开启：http://localhost:8002')
})

// 因为阶段三的逻辑，差不多都写好了，判断也被：路由表和跳转表，压缩到了机制。但是我还是试着将：文件判断和文件读取，移出request事件。
// 差不多完成封装了，那么阶段五，目前就这样吧！
// 但是调用函数又忘记写了：await，要不是IDE提醒，后续会报错一次。
// 当前每轮请求会出现：The "path" argument must be of type string. Received undefined。"path" 参数的类型必须是字符串。收到的是 undefined
// 出现的原因是：每轮最后会：/favicon.ico（或者任何一个未登记路径）。/favicon.ico 浏览器特性——浏览器图标。并不是前面的路由出现了问题