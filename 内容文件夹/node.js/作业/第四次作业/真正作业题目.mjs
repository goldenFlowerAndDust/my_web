// 先导入连接次
import pool from './题目-模块mysq-练习建立连接池l.mjs'

// 题目一：使用连接池执行查询时，通常使用哪个方法获取连接？
const conn = await pool.getConnection()
try {
    const [rows] = await conn.query('SELECT * FROM students')
    const [ages] = await conn.query('SELECT * FROM students WHERE age = 20')
    console.log(rows)
    console.log("年龄 =  20")
    console.log(ages)
} catch (err){
    console.log(err.message)
} finally {
   conn.release()
}

await pool.end()