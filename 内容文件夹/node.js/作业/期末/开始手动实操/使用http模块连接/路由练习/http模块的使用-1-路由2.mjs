// 第一步：只引 node:http，创建服务器，监听一个固定端口。

import http from 'node:http' // 因为我用的是mjs，ESM，使用import 导入
import path from 'node:path'
import fs from 'node:fs/promises'

// 导入自己的工具箱
import {promise_exists} from '../../自建工具箱/judged_path.mjs' //因为promises只有报错，没有返回布尔值机制

// 创建服务器

const server = http.createServer() // 创建服务器对象，类似MySQL的连接池



// 先监听事件 // async 异步
server.on('request', async (request,response) => {
    // request ——> 请求对象——用于接收用户传回的部分：请求方式、请求路由等等   简写：req
    // response ————>响应对象————用于设置响应头、响应方式、状态码、回复内容、响应体 简写：res

    // 第二步：在请求回调里先只做一件事：打印 method 和 url，然后立刻结束响应。
    const {method, url} = await request // 请求：method——>请求方式、url————> 请求地址

    // 打印
    console.log('请求方式是：', method)
    console.log('请求地址是：', url)

    // 先判断文件是否存在
    // 通过要求，故意写一次：不存在的路经
    const noIndexPath = path.join(import.meta.dirname,'第二次学习路由-html','不存在的文件.html')
    // path.join会自动拼接路径 import.meta.dirname 是ESM的方法。对应 CJS的：path.join(_dirname,...)

    //然后进行判断
    const bool = await promise_exists(noIndexPath)
    if (bool) { // 当文件存在
        // 读取文件信息
        const text = await fs.readFile(noIndexPath, 'utf8')
        await response.writeHead(200, {'Content-Type': 'text/html;charset=utf-8'})
        response.end(text)
        return
    }
    // 第一阶段其实已经差不多写完了。就是将回复的进行替换
    // 还记得，没写响应体——会死循环吗？
    await response.writeHead(200, {'Content-Type': 'text/html;charset=utf-8'}) // 设置响应头、响应方式、状态码. //外部已经强制制定200状态码
    // 200 是状态码？一般表示成功,
    // Content-Type：设置传回的文本采取什么方式，我目前：text/html——会渲染标签，
    // charset=utf-8：设置字体编码，防止中文乱码
    //读取 index.html 文件内容
    // 动态获取index路径
    const indexPath = path.join(import.meta.dirname,'第二次学习路由-html','index.html') //是path方法，不是fs的方法记住了
    // 已知路径，通过fs
    const text = await fs.readFile(indexPath, 'utf-8') // 获取文本，utf-8编码
    // 读取错误路径——异常捕获
    await response.end(text) // 替换成回复内容 ————> 写到这一步其实已经完成了 ————> 这是正常的，如果try-catch执行了，下面永远走不到，都会被return退出函数
    // 以上这些就是写前端了，h1——一级标签、style——行内样式、字体颜色：红色、字体居中
    // 因为那个文件不存在。当文件存在，变不会读取，目录。
})

// 监听一个固定的窗口
server.listen(3000, () => {
    console.log('服务器已经开启：http://localhost:3000') // 设定的是3000端口
})

// 验收测试————>因为没有写：请求体和响应体，没写:end()，所以会一直转圈，死循环。
// 二次测试————>有一个值得注意的是：会有两次请求。
// 第二条 /favicon.ico 是浏览器自动发来要标签页图标的，不是我的代码发出的请求，路由表里没有它所以返回 404 属于正常现象。
// 那么第一阶段收官


// 暂时写在这里：
// 第二阶段：
// 1. 在页面目录里放一个首页 HTML，服务器读出来当作响应体返回，同时设置 Content-Type 为 text/html;charset=utf-8。
// 2. 故意做一次反面实验：先把 200 响应头写死，再去读一个不存在的文件，看终端报什么错 —— 第二步算是完成了。记住中途不能修改响应体
// 3. 改成「先读文件，成功了写 200，失败了写 404」，再重复上一步。——开始第三步，先判断文件，再写响应体
// 结论总结：绕了那么远：
// 1.全部栽在：响应体二次修改，以后切记。——后续第二次try-catch接住异常，变不会报错了
// 2.也确明白了：响应体需要在所有判断之后，写。保证不冲突。也就是需要先判断路径是否存在，在写回复。
// 3.需要判断多个文件，请求，就引出了后续路由的使用。
// 4.正常情况下：
// 判断：不存在的文件,html，如果不存在，那么就应该写响应头：404之类的，以上为了演示没写else分支
// 正常使用场景，单个html，有自己的响应头和响应体，这就是路由要解决的问题。
// 纠正错误：writeHead是响应头、end()才是响应体。弄混了。

