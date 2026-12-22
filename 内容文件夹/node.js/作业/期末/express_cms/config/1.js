const fs = require('fs');
const path = require('path');
const { BSON } = require('bson');

// 1. 配置你的文件路径
const inputBsonFile = 'C:\\Users\\Administrator\\Desktop\\express_cms\\nav.bson'; 
const outputJsonFile = 'C:\\Users\\Administrator\\Desktop\\express_cms\\nav.json'; 

// 2. 读取 BSON 二进制文件
const data = fs.readFileSync(inputBsonFile);

// 3. 将二进制数据解析为 JSON 数组
// BSON.deserialize 遇到连续多个文档时，需要传入 { promoteValues: false } 等参数处理流
// 这里使用 BSON 库自带的流解析方法更稳妥：
let documents = [];
let offset = 0;
while (offset < data.length) {
    // 读取每个文档的长度（前4个字节）
    const docSize = data.readUInt32LE(offset);
    // 截取单个文档的二进制并反序列化
    const doc = BSON.deserialize(data.slice(offset, offset + docSize));
    documents.push(doc);
    offset += docSize;
}

// 4. 将解析后的数组写入 JSON 文件
fs.writeFileSync(outputJsonFile, JSON.stringify(documents, null, 2), 'utf8');
console.log('✅ 转换成功！已生成 manager.json 文件。');