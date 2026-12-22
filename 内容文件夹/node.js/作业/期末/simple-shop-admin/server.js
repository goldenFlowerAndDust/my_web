/*
  最简单的商品管理后台 —— 后端全部在这个文件里，从上往下读就行。
  运行： node server.js
*/
const express = require('express');
const mongoose = require('mongoose');
const session = require('express-session');
const cors = require('cors');
const multer = require('multer');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

const Product = require('./models');
const { MONGO_URI, fillIfEmpty } = require('./seed');

// ---------- 1. 基本配置 ----------
const app = express();
const PORT = 3000;
const ADMIN_USER = 'admin';
const ADMIN_PASS = '123456'; // 演示账号密码，实际项目请加密保存
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(24).toString('hex');

// ---------- 2. 中间件 ----------
app.use(cors({ origin: true, credentials: true })); // 允许跨域并携带 cookie
app.use(express.json());                            // 解析 JSON 请求体
app.use(session({                                   // session 存登录状态，浏览器拿到 cookie
  name: 'shop.sid',
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 8 },
}));
app.use(express.static(path.join(__dirname, 'public'))); // 静态页面和上传的图片都从这里读

// ---------- 3. multer 图片上传 ----------
const uploadDir = path.join(__dirname, 'public', 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => {
      const name = Date.now() + '-' + crypto.randomBytes(4).toString('hex') + path.extname(file.originalname);
      cb(null, name);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 }, // 最大 5MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('只能上传图片'));
  },
});

// 小工具：统一捕获 async 函数里的错误
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// 没登录就不要访问后台接口
function needLogin(req, res, next) {
  if (req.session.user) return next();
  return res.status(401).json({ message: '请先登录' });
}

// ---------- 4. 路由（三层） ----------
// 第一层：/api
const apiRouter = express.Router();

// 第二层：/api/auth  —— 登录相关
const authRouter = express.Router();
authRouter.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (username === ADMIN_USER && password === ADMIN_PASS) {
    req.session.user = { username: ADMIN_USER };
    return res.json({ username: ADMIN_USER });
  }
  return res.status(401).json({ message: '账号或密码错误' });
});
authRouter.post('/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});
authRouter.get('/me', (req, res) => {
  if (!req.session.user) return res.status(401).json({ message: '未登录' });
  return res.json({ username: req.session.user.username });
});

// 第二层：/api/admin —— 后台接口，全部需要登录
const adminRouter = express.Router();
adminRouter.use(needLogin);

adminRouter.get('/stats', wrap(async (req, res) => {
  const total = await Product.countDocuments();
  const onSale = await Product.countDocuments({ onSale: true });
  const stock = await Product.aggregate([{ $group: { _id: null, value: { $sum: '$stock' } } }]);
  res.json({ total, onSale, offSale: total - onSale, stock: stock[0]?.value || 0 });
}));

// 第三层：/api/admin/products —— 商品增删改查
const productRouter = express.Router();

productRouter.get('/', wrap(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = 8;
  const filter = {};
  if (req.query.keyword) filter.name = { $regex: req.query.keyword, $options: 'i' };
  if (req.query.status === 'on') filter.onSale = true;
  if (req.query.status === 'off') filter.onSale = false;

  const [list, total] = await Promise.all([
    Product.find(filter).sort({ createdAt: -1 }).skip((page - 1) * pageSize).limit(pageSize),
    Product.countDocuments(filter),
  ]);
  res.json({ list, total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) });
}));

productRouter.post('/', upload.single('image'), wrap(async (req, res) => {
  const { name, category, price, stock, description } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ message: '商品名称不能为空' });
  const product = await Product.create({
    name: name.trim(),
    category: category || '未分类',
    price: Number(price) || 0,
    stock: Number(stock) || 0,
    description: description || '',
    image: req.file ? `/uploads/${req.file.filename}` : '',
    onSale: req.body.onSale !== 'false',
  });
  res.json(product);
}));

productRouter.put('/:id', upload.single('image'), wrap(async (req, res) => {
  const data = {
    name: req.body.name,
    category: req.body.category || '未分类',
    price: Number(req.body.price) || 0,
    stock: Number(req.body.stock) || 0,
    description: req.body.description || '',
    onSale: req.body.onSale !== 'false',
  };
  if (req.file) data.image = `/uploads/${req.file.filename}`;      // 换了新图片
  else if (req.body.image) data.image = req.body.image;            // 没换图，保留原图
  const product = await Product.findByIdAndUpdate(req.params.id, data, { new: true });
  if (!product) return res.status(404).json({ message: '商品不存在' });
  res.json(product);
}));

productRouter.patch('/:id/status', wrap(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) return res.status(404).json({ message: '商品不存在' });
  product.onSale = !product.onSale; // 上架 / 下架 互相切换
  await product.save();
  res.json(product);
}));

productRouter.delete('/:id', wrap(async (req, res) => {
  const product = await Product.findByIdAndDelete(req.params.id);
  if (!product) return res.status(404).json({ message: '商品不存在' });
  res.json({ ok: true });
}));

adminRouter.use('/products', productRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/admin', adminRouter);
app.use('/api', apiRouter);

// ---------- 5. 错误处理 ----------
app.use((err, req, res, next) => {
  console.error(err);
  res.status(400).json({ message: err.message || '服务器出错了' });
});

// ---------- 6. 启动 ----------
async function start() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('MongoDB 已连接：' + MONGO_URI);
    const count = await fillIfEmpty(); // 数据库是空的就自动写入 20 条商品
    if (count) console.log(`已自动写入 ${count} 条商品数据`);

    app.listen(PORT, () => {
      console.log('\n========== 商品管理后台已启动 ==========');
      console.log(`打开网址： http://localhost:${PORT}`);
      console.log(`账号： ${ADMIN_USER}   密码： ${ADMIN_PASS}`);
      console.log('========================================\n');
    });
  } catch (err) {
    console.error('启动失败：', err.message);
    console.error('请确认 MongoDB 已经启动（默认地址 127.0.0.1:27017）');
    process.exit(1);
  }
}

start();
