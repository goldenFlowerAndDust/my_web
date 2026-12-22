const mongoose = require('mongoose');

// 1. 连接本地 MongoDB 数据库（mydb 是数据库名）
mongoose.connect('mongodb://localhost:27017/mydb')
  .then(() => console.log('✅ MongoDB 连接成功'))
  .catch(err => console.error('❌ 连接失败:', err));

// 2. 定义 Schema（相当于定义数据库表的结构/Java里的实体类）
const userSchema = new mongoose.Schema({
  username: { type: String, required: true }, // 用户名，必填
  age: { type: Number, min: 18 },             // 年龄，最小18岁
  createdAt: { type: Date, default: Date.now }// 创建时间，默认当前时间
});

// 3. 将 Schema 编译成 Model（相当于生成操作这张表的 DAO/Mapper 层）
// 注意：这里首字母大写的 'User'，Mongoose 会自动映射到数据库里复数小写的 'users' 集合
const User = mongoose.model('User', userSchema);

// 4. 执行增删改查操作 (使用 async/await 让异步代码看起来像同步)
async function main() {
  try {
    // 【增】创建一条数据
    const newUser = await User.create({ username: '张三', age: 25 });
    console.log('新增用户:', newUser);

    // 【查】查询所有用户
    const allUsers = await User.find();
    console.log('所有用户:', allUsers);

    // 【改】根据条件更新数据
    await User.updateOne({ username: '张三' }, { $set: { age: 26 } });
    console.log('更新成功');

    // 【删】根据条件删除数据
    await User.deleteOne({ username: '张三' });
    console.log('删除成功');

  } catch (error) {
    console.error('操作出错:', error);
  } finally {
    // 操作完成后关闭数据库连接
    mongoose.connection.close();
  }
}

// 运行主函数
main();