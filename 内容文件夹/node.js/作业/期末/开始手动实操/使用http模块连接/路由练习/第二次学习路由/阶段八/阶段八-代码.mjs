// 经过前面七个阶段，关于node:http，已经学完了。
// 现在将所学的知识转移到express，框架。
// 所谓框架：就是有人，将复杂的操作，封装成了方法。

// 那么开始吧！


// 第一步，安装express包：在当前文件夹目录打开命令行，npm、cnpm、yarn 。都可以安装。npm是安装node.js自带的。
// cnpm、yarn是需要通过npm，安装。npm和cnpm安装方式一致。npm/cnpm install 包名。 yarn add 包名。
// 简单方法：打开文件资源管理器，然后地址栏 最前面 cmd 空格 ——>最后回车
// 然后就是导入进来——>mjs——>ESM——import

import express from 'express' // 导入成功
// 先将路由前端脚本以及必要路径准备
import path from 'node:path'

// 当前文件根目录上一层——可理解为API表的文件根目录
const ROOT_directory = path.join(import.meta.dirname, '..') // import.meta.dirname——当前目录，当前根目录，在上一层
// 路由前端脚本根目录
const Rounting_directory = path.join(ROOT_directory, '路由前端脚本')

// 步骤一：先搭建简易服务器。建立变量 app = express() + 端口监听 变量 app.listen(端口,()=>{}) 从这一看，就已经比http，少了写步骤

const app = express()

// 写路由表
const Router_table = {
    '/': 'index.html',
    '/about': 'about.html',
    '/hobby': 'hobby.html',
    '/study': 'study.html',
}

// 写跳转表
const Jump_table = {
    '/go-about': '/about',
    '/go-hobby': '/hobby',
    '/go-study': '/study',
}

// 写API表
const API_table = {
    '/api/about': 'json/packdocut.json',
    '/api/study': 'json/packdocut.json',
    '/api/hobby': 'json/packdocut.json',
    '/api/post': '阶段八/post.txt'
}

// 步骤二：写一个GET请求，放到网页上
// 因为我是多个路由一起创建，在正常生活中，很少一次创建多种路由，也不对，应该是我比较喜欢管理，统一。
for (let [route, address] of Object.entries(Jump_table)) {
    // 注册跳转表
    app.get(route, (req, res) => {
        console.log(req.query)
        console.log(req.params)
        res.redirect(address)
    })
}
// 注册 路由表
for (let [route, address] of Object.entries(Router_table)) {
    app.get(route, (req, res) => {
        console.log(req.query)
        res.sendFile(path.join(Rounting_directory, address))
    })
}

// 注册 API表
for (let [route, address] of Object.entries(API_table)) {
    app.get(route, (req, res) => {
        console.log(req.query)
        res.sendFile(path.join(ROOT_directory, address))
    })

    app.use(express.urlencoded()) // 处理<from method='post'> 的表单
    app.use(express.json()) // 处理fetch 发的 application/json
    app.use(express.text()) // 不写中间件，body是undefined
    app.post(route, (req, res) => {
        console.log(req.body)
        res.sendFile(path.join(ROOT_directory, address))
    })
}

// 路由兜底
app.use((req, res) => {
    res.status(404).send('404 Not Found')
})

// 服务器兜底——文件丢失等
app.use((err, req, res, next) => {
    console.log('错误原因：', err.path)
    res.status(err.status || 500).send('服务器出错！！！')
    next()
})

app.listen(8004, () => {
    console.log('端口服务器已经打开：http://localhost:8004')
})
