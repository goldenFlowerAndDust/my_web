// 先导入连接次
import pool from './题目-模块mysq-练习建立连接池l.mjs'
import {otherConn as newPool} from './题目-模块mysq-练习建立连接池l.mjs'

// 题目一：使用连接池执行查询时，通常使用哪个方法获取连接？
const conn = await pool.getConnection()
try {
    const [rows] = await conn.query('SELECT * FROM students')
    const [ages] = await conn.query('SELECT * FROM students WHERE age = 20')
    console.log(rows)
    console.log("年龄 =  20")
    console.log(ages)


    // 题目二：在 Node.js 中使用 mysql 模块向表中插入数据时，那个语法是防止SQL注入
    // 非防注入方式
    const [reslut] = await conn.query("INSERT  ignore into students(students_id,name,gender,age,class_name) values('20263101683','疯子','男',50,'数控三班')")
    console.log(reslut.affectedRows)

    // 防注入方式一：? 占位 + 数组兜底
    const [result] = await conn.query("INSERT ignore into students(students_id, name, gender, age, class_name) values(?,?,?,?,?)",
        ['20263101666', '人才', '男', 25, '软件技术四班']
    )
    const insertID = result.insertId
    const [refer_newline] = await conn.query("SELECT * FROM students WHERE id = ?", [insertID])
    console.log(refer_newline)

    // 防注入方式二：:字段【占位】 + 对象兜底 ，前提：连接池子需要：namedPlaceholders:true
    const [result_DELETE] = await conn.query("DELETE FROM students WHERE name = :name", {name: '疯子'})
    console.log("删除名字为：疯子，数据，共有", result_DELETE.affectedRows + '条数据')

    // 防注入方式一变形。？占位 + execute方法 + 数组
    // 先写MySQL语法
    const refer_newline2 = "insert ignore into students (students_id, name, gender, age, class_name) values(?,?,?,?,?)"
    const refer_newline2_array = [
        ['2026888', '王五', '女', 18, '软件技术三班'],
        ['2026889', '龙傲天', '女', 18, '软件技术二班'],
        ['2026988', '佳豪', '女', 18, '软件技术三班'],
    ]
    const ids = [] // 获取insertId
    for (let row of refer_newline2_array) {
        const [rows] = await conn.execute(refer_newline2, row)

        if (rows.insertId <= 0) {
            continue
        }
        ids.push(rows.insertId)
    }
    const place = ids.map(() => '?').join(',') // 通过ids数组长度，生成对应数量的占位符
    if (ids.length !== 0) {
        const [select_newlines] = await conn.query(
            `SELECT *
             FROM students
             where id in (${place})`, // 通过 in()方法，查询所有符合条件——>将占位符插入
            ids) // 将id数组，放入

        console.log(`新增：${ids.length}条数据\n${JSON.stringify(select_newlines, null, 2)}`)
    } else {
        console.log("所有行均跳过，没有添加行")
    }

    // 特殊：？占位符 + 对象兜底。那么：键变成字段、值就是字段的值。如 query("select * from students set ?",{'name':'张三','age':15}) 等价于：query("select * from students set name:'张三',age=15"
    // 单个可以直接写对象，多个必须是数组，对象也在数组内！
    // execute 不行，只能是数组、且不会将对象解析成列表。MySQL列表 是 ： (key=value,key=value,...)
    const [old_result] = await conn.query("SELECT * FROM students where id=?", [5])
    await conn.query("update students set ? where id= ?", [{'name': '老虎', 'age': 15}, 5])
    const [row] = await conn.query("SELECT * FROM students where id=?", [5])
    console.log("修改前", old_result)
    console.log("修改后", row)

    // 使用 mysql 模块查询时，若只想获取一行数据
    async function select(){
        const [row,fields] = await conn.query("SELECT * FROM students")
        console.log("查询全部行\n", rows,"\n共" + row.length,'条数据')
        console.log("查询单行-目前第一行\n", row[0])
        console.log("列数据", fields)
        console.log("获取所有字段", fields.map(f => f.name)) // 通过。筛选.name，获取所有原始字段名
        console.log("获取所有字段", fields.map(f => f.orgName)) // 通过。筛选.orgName，获取所有字段修改后的字段名
    }
    // 调用函数
    await select()

    // 使用 mysql 模块执行查询语句后，查询结果通常通过回调函数的哪个参数获取？
    // 我目前用的是：promise，没有回调函数。返回的数组：[rows, fields]——>【行查询结果，列元数据，不是查询结果】
    // 正常非promise版本，回调函数：(err, results, fields)——>(错误信息, 行查询, 列元数据，不是查询结果)
    // createConnection——>单连接只有：query、execute、end三个方法
    // createPool——>连接池：有：query、end、release、getConnection、execute。
    async function connection(){
        // 在 Node.js 中使用 mysql 模块创建数据库连接时。方法：createConnection。
        // 使用另一个，数据库
        const [rows] = await newPool.query("select * from students")
        console.log('其他数据库查询(使用createConnection)方法',rows)
        console.log("rows的数据类型是：[Array]，判断结果是：", Array.isArray(rows))
        newPool.end()
    }
    // 调用函数
    await connection()

    // 注意事项
    //正常情况：通过：createConnection建立的连接，需要先通过：字面量.connect——>建立连接，提前捕获错误。
    //但是 直接使用：query()，相当于，建立了连接。考试看情况
} catch (err) {
    console.log(err.message)
} finally {
    conn.release()
}

await pool.end()