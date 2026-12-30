// 按要求先复制，阶段六-代码2的内容

// 先第一步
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

// 路由表就是将对应的：url 以及 需要返回的内容，进行匹配，可视化以及维护方便。当然可以不写，后续维护起来很困难
// 路由表
const Routing = {
    '/': 'index.html',
    '/about': 'about.html',
    '/study': 'study.html',
    '/hobby': 'hobby.html',
}

// 跳转表——第一次请求：输入对应的键，然后会回调给浏览器，location。返回对应的值。然后：浏览器会根据值，将url返回，进行第二次请求——也就是路由表
const route_judge = {
    '/go-about': '/about',
    '/go-study': '/study',
    '/go-hobby': '/hobby',
}

// 写api表
const API = {
    '/api/about': 'json/packdocut.json', // json在第二次学习路由 内
    '/api/study': 'json/packdocut.json',
    '/api/hobby': 'json/packdocut.json',
    '/api/post': '阶段七/post1.txt' // 同一个API 约定，期望保持 文件根目录一致。阶段七 在第二次学习路由 内
}
// 什么是 /api/？这是开发者之间的命名约定，不是 HTTP 的语法规定。
// 以 /api 开头的路径，约定「只回数据（JSON / 文本），不回整页 HTML」，
// 供页面里的 JavaScript 用 fetch 取走，再自己渲染成表格等内容。
// 注意它不天然更安全：浏览器照样能直接访问 /api 看到原始数据，
// 它只是把「数据接口」和「页面路由」分开，方便前后端对接与维护。
// 前端怎么把「我要查什么」传给后端？目前就靠请求地址：路径即指令，
// 后端拿 req.url 查表决定回哪份数据；查询条件与表单数据留到后面的阶段。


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

        // 老样子，判断是否是对应的请求
        if (API[url]) {
            // 是的话，那就读取文件
            const {status, information} = await setHtmlFile(API[url], Root_Directory) // json根目录与当前文件是兄弟，所以引用根目录即可，不要是前端路由的目录
            if (status === null) {
                res.writeHead(404, {'Content-Type': 'text/plain;charset=utf-8'})
                res.end(information)
                return
            }
            // 写响应头
            res.writeHead(200, {'Content-Type': 'application/json;charset=utf-8'}) //还记得约定以及，我们要传给前端的是什么吗？json文件
            res.end(information)
            return
        }

        // 然后查表、判断，以及回复内容
        const {status, information} = await setHtmlFile(Routing[url], route_Directory) // 注意，形参必须一一对应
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
    } else if (method === 'POST') { // 别忘记了，请求方法必须是全部大写
        // 先查表 —— 通过查询，先查表，再接收body，然后写回复
        if (!API[url]) { //没有才走这个分支
            res.writeHead(404, {'Content-Type': 'text/plain;charset=utf-8'})
            res.end('未识别到对应API路由')
            return
        }

        // 新建POST分支
        // 先通过 res,on(data,chunk => {}) 拿到，post请求数据，chunk——大块(buffer)，最后要进行拼接
        let body = '' // 尽量给初始值，不然会 undefined+
        req.on('data', chunk => {
            body += chunk
            // 最后可以打印出来看看，是不是，前端发过来的
            console.log(body)
        })
        // 上面 data 事件是文件流入进来

        req.on('end', async () => {
            // end 事件，是当文件全部流入结束，在这里，写响应体，最好，能接收到完整的信息

            // 因为文件都在外面，所以需要 fs读取，使用方法——setHtmlFile()
            const {status, information, path} = await setHtmlFile(API[url], Root_Directory)
            if (status === null) {
                res.writeHead(500, {'Content-Type': 'text/plain;charset=utf-8'})
                res.end('后端服务器出现了问题，请联系管理员' + ':' + information)
                console.log(path)
                return
            }

            // 要恢复的文件，各不相同，/api/post——txt。其他 json
            if (url === '/api/post') {
                res.writeHead(200, {'Content-Type': 'text/plain;charset=utf-8'})
                res.end(information)
                console.log(information)
                return
            }

            res.writeHead(200, {'Content-Type': 'application/json;charset=utf-8'})
            res.end(information)

            // 别忘了，要加return，res.end并不是整个程序执行结束，会出现，响应头二次修改错误
        })
    } else {
        res.writeHead(405, {'Allow':'POST,GET','Content-Type': 'text/plain;charset=utf-8'})
        res.end('405 Method Not Allowed')
        return
    }

})

// 还记的阶段四：变量提升。直接写function name(){}，可以先调用后定义
async function setHtmlFile(filename, root) { // root 文件读取的根目录，因为当前api读取是别的目录，最好作为参数传递。
    try {
        /*
        *   注意，原本这里的filename是内部请求，现在移动至外部，该函数，只读取文件，返回内容，不在做表判断
        * */
        // 读取文件
        const txt = await fs.readFile(path.join(root, filename), 'utf-8')
        // 导出结果
        return {'status': true, 'information': txt, 'path': undefined}
    } catch (err) {
        console.log(err.message)
        return {'status': null, 'information': err.message, 'path': err.path}
    }
}

// 然后开始监听端口
server.listen(8003, () => {
    console.log('服务器已经开启：http://localhost:8003')
})

// 在这里，通过命令行，测试一下
// 记住：import 是 ESM的语法，Cjs没有。不要弄错了
// data、end是请求体事件

//以上用的是命令行测试。使用fetch请求一次。
//从结果可以看到，很成功。

// 快下课了，知识总结，中午再说，到目前为止，http其实算是已经学完了，下一步，进军express