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
const route_Directory = path.join(Root_Directory,'路由前端脚本')

// 路由表
const Routing = {
    '/': 'index.html',
    '/about': 'about.html',
    '/study': 'study.html',
    '/hobby': 'hobby.html',
}

// 跳转表——第一次请求：输入对应的键，然后会回调给浏览器，location。返回对应的值。然后：浏览器会根据值，将url返回，进行第二次请求——也就是路由表
const route_judge = {
    '/go-about':'/about',
    '/go-study':'/study',
    '/go-hobby':'/hobby',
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

        // 然后查表、判断，以及回复内容
        const fileName = Routing[url]
        if (!fileName) {
            // 再写响应头——第二次请求，所以并不是更改请求，导致报错，也是为什么，302要写在，200前面
            res.writeHead(404,{'content-Type': 'text/plain; charset=utf-8'})
            res.end('404 Not Found')
            return
        }
        // 读取对应文件信息

        // 读取对应文件信息
        const txt = await fs.readFile(path.join(route_Directory, fileName),'utf-8') // 因为已经做了判断了，如果文件不存在，会404。

        // 因为目前没有写路由，所以直接写响应即可
        res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'}) // plain——文本，不会渲染标签。utf-8编码，防止中文乱码
        res.end(txt)

        // 到目前为止，后端关于路由的配置已经，完整了，试着运行下
    }

})

// 然后开始监听端口
server.listen(8000,()=>{
    console.log('服务器已经开启：http://localhost:8000')
})


// 目前为止：简单的服务器已经创建成功了，运行看下——>可以看到，已经没啥问题了。
// 第二步：创建路由表以及对应的文件。
// 所有文件已经配好了。开始写路由表。
// 忘记设计主页了，设置上去
// plain是纯文本
// 通过实测，路由表已经大致了解了。主要就是方便查询、以及维护。不适用路由表，数据分散，且需要多个if判断。
// 路由本身就是：request.url()——>通过后续判断，显示对应的内容
// 新知识点：跳转表，主要是用于 302 跳转，与路由表类似，统一管理。
/*
*   关于302整体执行流程：
*       1.打开服务器，进入默认主页
*       2.地址栏输入：对应跳转表键，执行302响应头，return退出这一次请求
*       3.然后传给浏览器，浏览器收到：location:url 信息，再一次请求服务器
*       4.服务器收到第二次请求：正确的url请求，判断url是否有对应信息(路由表的值)
*           1.没有走 404 这条直线
*           2.有，先读取内容，然后 响应头:200 ,响应体:内容。
*       5.以上是整个过程
* */

/*
*   总结遇到的问题：
*       1.将跳转302与get请求混为一谈，导致左右脑互博。
*       2.正确步骤：先确定：路由表、跳转表。先写302，然后200。302需要做判断+return。
*       3.writeHeader()写成setHeader()
*       4.多余写的200，未被删除
*       5.没有规定读取：utf-8，留下中文乱码可能性
* */

// 到目前为止，阶段三算是完成了，多出一个302请求。至于判断文件是否存在，已经被：const fileName = Routing[url]——解决了。没有会undefined——falsey——假值。