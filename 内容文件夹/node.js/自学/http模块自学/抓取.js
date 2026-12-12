const http = require('http');
const Server = http.createServer().listen(3000, () => {
    console.log('服务器已经开启')
})


Server.on('listening', () => {
        console.log('http://127.0.0.1:' + Server.address().port)
    })

Server.on('request',(req, res) => {
    // 获取请求方法、url 和请求头
    const { method, url, headers } = req

    // 记录请求信息
    console.log(`收到 ${method} 请求，路径：${url}`)
    console.log(`请求头:`, headers)

    // 根据请求方法处理
    if (method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'text/html;charset=utf-8' })
        res.write('<h1 style="color:blue">这是一个 GET 请求</h1>')
        res.end('这是一个 GET 请求\n')
    } else if (method === 'POST') {
        let body = ''

        // 收集 POST 数据
        req.on('data', chunk => {
            body += chunk
        })

        // 数据收集完毕
        req.on('end', () => {
            console.log('POST 数据：', body)
            res.writeHead(200, { 'Content-Type': 'text/html;charset=utf-8'})
            res.write('<h1>这是一个 POST 请求</h1>') // 还是没有识别标签。以及UTF-8格式
            res.end('数据已接收\n')
        })
    } else {
        res.writeHead(405, { 'Content-type': 'text/plain' })
        res.end('方法不允许\n')
    }
})

console.log("html")
