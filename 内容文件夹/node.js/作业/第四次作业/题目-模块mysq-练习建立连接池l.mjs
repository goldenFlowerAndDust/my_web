// 当前不是题目：先建立连接池
import mysql2 from 'mysql2/promise' // 导入mysql2 模块

// 导入path模块
import path from 'node:path'


// 读取 .env 文件内容，写入：process.env内
try {
    process.loadEnvFile(path.join(import.meta.dirname, '.env'))
} catch {
    console.log('抱歉，没有找到，.evn文件')
}


const connection = /** @type {import('mysql2/promise').Pool} */ (
    mysql2.createPool({
        host: process.env.DB_HOST || '127.0.0.1',
        port: Number(process.env.DB_PORT) || 3306,
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD ?? '',
        database: process.env.DB_NAME || 'new_student_app',
        waitForConnections: true,
        connectionLimit: 0,
        queueLimit: 0,
        allowPublicKeyRetrieval: true,
        dateStrings: true,
        namedPlaceholders: true // 可以使用第二种注入方式
    }))

// 暴露接口
export default connection