// 商品的数据结构： mongoose 会把这个结构对应到 MongoDB 的商品集合
const mongoose = require('mongoose');

const productSchema = new mongoose.Schema(
  {
    name: String,        // 商品名称
    category: String,    // 分类
    price: Number,       // 价格
    stock: Number,       // 库存
    description: String, // 描述
    image: String,       // 图片地址，例如 /uploads/xxx.png
    onSale: Boolean,     // true = 上架，false = 下架
  },
  { timestamps: true }   // 自动加 createdAt / updatedAt
);

module.exports = mongoose.model('Product', productSchema);
