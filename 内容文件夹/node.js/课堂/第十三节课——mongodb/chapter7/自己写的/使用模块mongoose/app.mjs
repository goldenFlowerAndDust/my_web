import mongoose from 'mongoose' // 导入

// 连接本地 mongoDB 数据库
try {
    async function connectDB() {
        await mongoose.connect('mongodb://localhost:27017/myMongoDB')
        console.log('数据库连接成功')
    }
    await connectDB()

    // 通过 Schema 创建集合
    try {
        const userSchema = new mongoose.Schema( // mongoose.Schema()——创建集合模板，本身是同步操作，不需要await
            {
                // id: { // mongoose 会自动创建 _id 字段，作为主键，类型为 ObjectId，保证唯一性，所以不需要手动创建 id 字段
                //     type: String,
                //     required: true, // 必填项，true——必填，false——非必填
                //     unique: true, // 唯一性，true——唯一，false——非唯一
                //     default: 
                // },
                name: {
                    type: String, // 数据类型：后续会转成定义的数据类型，当前：字符串类型
                    required: true, // 必填项，true——必填，false——非必填
                    unique: false, // 唯一性，true——唯一，false——非唯一
                    default: '匿名用户' // 默认值，若不传参，则默认值为匿名用户
                },
                age: {
                    type: Number, // 数据类型：后续会转成定义的数据类型，当前：数字类型
                    required: true, // 必填项，true——必填，false——非必填
                    unique: false, // 唯一性，true——唯一，false——非唯一
                    default: 0 // 默认值，若不传参，则默认值为0
                },
                city: {
                    type: String, // 数据类型：后续会转成定义的数据类型，当前：字符串类型
                    required: false, // 必填项，true——必填，false——非必填
                    unique: false, // 唯一性，true——唯一，false——非唯一
                    default: '未知' // 默认值，若不传参，则默认值为未知
                },
                address: {
                    type: String, // 数据类型：后续会转成定义的数据类型，当前：字符串类型
                    required: false, // 必填项，true——必填，false——非必填
                    unique: false, // 唯一性，true——唯一，false——非唯一
                    default: '未知' // 默认值，若不传参，则默认值为未知
                }
            }
        )

        // 创建集合
        const User = mongoose.model('User', userSchema) // mongoose.model()——创建集合，第一个参数是集合名，第二个参数是集合模板

        try {
            // 创建数据
            const doc = await User.create({ name: '张三', age: 25, city: '江西省', address: '' })
            // mongoose.model().create()——创建数据，第一个参数是数据对象，新的mongoDB，mongoose.create()没有callback回调函数，返回的是一个添加的内容，
            // 所以需要使用try catch捕获异常，若添加失败，则会抛出异常，若添加成功，则会返回添加的内容
            console.log('创建数据成功', doc)
        } catch (error) {
            console.log('创建数据失败', error.message)
        }


    } catch (error) {
        console.log('创建集合模板失败', error.message)
    }

} catch (error) {
    console.log('数据库连接失败', error.message)
} finally {
    await mongoose.disconnect() // 断开连接
    console.log('数据库断开连接')
}

