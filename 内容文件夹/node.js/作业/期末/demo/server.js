const express = require('express');
const multer = require('multer');
const path = require('path');

const app = express();

// 1. 托管 public 目录，让浏览器能访问 html 和图片
app.use(express.static('public'));

// 2. 配置 multer 存储引擎
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'public/uploads/'); // 存到 public/uploads 下
  },
  filename: (req, file, cb) => {
    // 用时间戳重命名防重复
    const uniqueSuffix = Date.now() + path.extname(file.originalname);
    cb(null, uniqueSuffix); 
  }
});
const upload = multer({ storage: storage }); // storage : 中文意思：存储、存储空间

// 3. 处理表单提交的上传路由
app.post('/upload', upload.single('avatar'), (req, res) => {
  if (!req.file) return res.status(400).send('没有收到文件');
  
  // 原生表单提交后，直接重定向回首页，或者返回一段简单的提示
  // 这里我们直接在页面上显示成功信息和图片
  res.send(`
    <h2>✅ 上传成功！</h2>
    <p>文件名：${req.file.filename}</p>
    <img src="/uploads/${req.file.filename}" style="max-width: 300px; border: 1px solid #ccc; padding: 10px;">
    <br><br>
    <a href="/">继续上传</a>
  `);
});

// 启动服务
app.listen(3000, () => {
  console.log('服务已启动，请打开浏览器访问: http://localhost:3000');
});