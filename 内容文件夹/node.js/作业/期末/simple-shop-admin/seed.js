// 这个文件只做一件事：往 MongoDB 里塞 20 条演示商品
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const Product = require('./models');

const MONGO_URI = 'mongodb://127.0.0.1:27017/simple-shop';

// 20 条商品：[名称, 分类, 价格, 库存, 描述]
const products = [
  ['无线蓝牙耳机', '数码', 199, 120, '主动降噪，续航 24 小时'],
  ['智能手表', '数码', 899, 60, '心率监测，多种运动模式'],
  ['机械键盘', '数码', 329, 88, '手感清脆，支持热插拔'],
  ['蓝牙音箱', '数码', 259, 95, '360 度环绕音效'],
  ['4K 显示器', '数码', 1699, 25, '27 英寸，广色域'],
  ['纯棉 T 恤', '服饰', 79, 300, '亲肤透气，多色可选'],
  ['运动跑鞋', '服饰', 359, 110, '轻量缓震，适合慢跑'],
  ['休闲双肩包', '服饰', 169, 80, '大容量，轻便护脊'],
  ['防晒冰袖', '服饰', 39, 500, '透气防晒，骑车必备'],
  ['保温杯', '家居', 99, 260, '12 小时保温，500ml'],
  ['香薰灯', '家居', 159, 76, '定时开关，助眠香氛'],
  ['桌面收纳盒', '家居', 69, 300, '多层分格，桌面整洁'],
  ['人体工学椅', '家居', 1199, 30, '腰背支撑，久坐不累'],
  ['便携咖啡机', '家居', 459, 42, '随时手冲一杯咖啡'],
  ['补水面膜', '美妆', 129, 210, '深层补水，敏感肌可用'],
  ['电动牙刷', '美妆', 269, 105, '声波清洁，五种模式'],
  ['挂耳咖啡', '食品', 79, 400, '10 包入，醇香手冲风味'],
  ['瑜伽垫', '运动', 159, 135, '防滑加厚，方便收纳'],
  ['露营折叠椅', '运动', 229, 48, '承重 150kg，轻松折叠'],
  ['儿童水彩笔', '母婴', 59, 180, '12 色可水洗，安全无毒'],
];

const colors = ['#6366f1', '#0ea5e9', '#f59e0b', '#10b981', '#ec4899', '#8b5cf6', '#f43f5e', '#14b8a6'];

function escapeText(str) {
  return String(str).replace(/[<>&"']/g, (c) => ({
    '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;',
  })[c]);
}

// 给每个商品生成一张简单的彩色图片，免得列表里空空的
function makeImages() {
  const dir = path.join(__dirname, 'public', 'uploads', 'seed');
  fs.mkdirSync(dir, { recursive: true });

  return products.map((p, i) => {
    const filename = `p${i + 1}.svg`;
    const file = path.join(dir, filename);
    if (!fs.existsSync(file)) {
      const color = colors[i % colors.length];
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300">
  <rect width="400" height="300" fill="${color}"/>
  <circle cx="340" cy="50" r="80" fill="#ffffff" opacity="0.12"/>
  <text x="200" y="150" text-anchor="middle" fill="#ffffff" font-size="28" font-family="Microsoft YaHei,Arial" font-weight="bold">${escapeText(p[0])}</text>
  <text x="200" y="190" text-anchor="middle" fill="#ffffff" opacity="0.85" font-size="16" font-family="Microsoft YaHei,Arial">${escapeText(p[1])}</text>
</svg>`;
      fs.writeFileSync(file, svg, 'utf8');
    }
    return `/uploads/seed/${filename}`;
  });
}

function buildDocs() {
  const images = makeImages();
  return products.map((p, i) => ({
    name: p[0],
    category: p[1],
    price: p[2],
    stock: p[3],
    description: p[4],
    image: images[i],
    onSale: i % 6 !== 5, // 每 6 个里有 1 个是下架状态，方便演示
  }));
}

// 启动服务时用：只有数据库为空才写入，不覆盖你后来改过的数据
async function fillIfEmpty() {
  const count = await Product.countDocuments();
  if (count > 0) return 0;
  await Product.insertMany(buildDocs());
  return products.length;
}

// 手动运行 node seed.js 时用：清空并重新写入 20 条
async function resetAll() {
  await Product.deleteMany({});
  await Product.insertMany(buildDocs());
  return products.length;
}

if (require.main === module) {
  (async () => {
    await mongoose.connect(MONGO_URI);
    const n = await resetAll();
    console.log(`已写入 ${n} 条商品数据到 MongoDB（数据库：simple-shop）`);
    await mongoose.disconnect();
    process.exit(0);
  })().catch((err) => {
    console.error('写入失败：', err.message);
    process.exit(1);
  });
}

module.exports = { MONGO_URI, fillIfEmpty };
