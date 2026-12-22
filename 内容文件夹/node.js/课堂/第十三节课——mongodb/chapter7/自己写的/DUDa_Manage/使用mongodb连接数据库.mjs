import { MongoClient } from 'mongodb'

const url = 'mongodb://127.0.0.1:27017'

const AppName = 'myMongoDB' /*新建数据库名*/

const collectionName = 'user' /*新建集合名*/

const client = new MongoClient(url) // 创建连接对象，类似mysql的createPool——连接池

try {
    await client.connect() // 连上数据库
    const db = client.db(AppName) // 类似 use 数据库 ——>但是只有切换，没有创建
    // 总结：
    // 1.new MongoClient()——创建连接对象(类似连mysql接池)
    // 2.通过连接池.db('数据库名')——选择数据库
    // 3. (1)：通过数据库对象.collection('集合名')——选择集合
    //    (2)：通过数据库对象.createCollection()——显式创建集合。数据库不存在会同时创建。数据库的数据来源于[数据库对象]
    // 4. 数据库和集合：隐式创建方法：在非查询状态，自动创建。比如：插入数据：insetOne()。。。
    // const users = await db.collection(collectionName) // 选择集合，不会创建，不在会报错。
    // 监听集合是否创建
    const exists = await db.listCollections({ name: collectionName }).toArray()
    const users = exists.length
        ? db.collection(collectionName)
        : await db.createCollection(collectionName) // 显式创建集合，只需要传参集合名字。数据库不存在会根据，数据库对象自动创建()
    // 插入一条数据（一）
    const newTxt = await users.insertOne({ 'name': '张三' }) //id由系统负责
    console.log(newTxt)
    // 查询校验+插入
    const mapExists = await users.find({ 'name': '王五' })
    if (!mapExists) {
        const newTxT = await users.insertOne({ _id: 'wangwu', 'name': '王五' }, { forceServerObjectId: false })
        console.log(newTxT)
    }
    // 插入多条数据 方法：insertMany()——第一个参数是数组，数组内是对应集合信息。第二个参数类似设置——可写可不写
    const TxtContents = await users.insertMany([
        { 'name': '老六', '年龄': 18, '地址': '江西省吉安市' },
        { 'name': '老七', '年龄': 25, '地址': '江西省吉安市' },
        { 'name': '老八', '年龄': 13, '地址': '江西省吉安市' },

    ])
    console.log(TxtContents)

    // 更新数据：同样updateOne() 和 updateMany()——同样效果，修改单条/多条，并且注意：第一个条件就是筛选-必须指定
    const refer = await users.updateOne({ 'name': '张三' }, { $set: { '年龄': 66, '地址': '江西省宜春市' } })
    console.log(refer)

    const refers = await users.updateMany(
        {
            $or: [
                { 'name': '王五' },
                { 'name': '老八' }
            ]
        },
        { $set: { '地址': '江西省上饶市' } }
    )
    console.log(refers)
    // 删除集合 方法：drop()删除集合——>前提是必须制定要删除的集合。users——上面指定：user集合
    // await users.drop()
    // await users.drop()
} catch (error) {
    console.log(error.message)
} finally {
    // 关闭连接对象(连接池)
    await client.close()
}