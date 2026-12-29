import fs from 'node:fs/promises'

async function exists(filePath){
    return fs.access(filePath,fs.constants.F_OK).then(()=>true,()=>false)
}
// access 是 node:fs/promises 自带的方法：检查失败时会 reject（抛 ENOENT 等错误）
// F_OK 是检查模式常量，表示「只判断文件是否存在」，不决定 Promise 成功还是失败
// 检查通过 → Promise fulfilled → 第一个回调返回 true
// 检查失败 → Promise rejected   → 第二个回调返回 false
// 这样把「异常」转成布尔值，方便外层直接用 if 判断，不会中断程序

export {exists as promise_exists} //我是as 重命名导出，所以导入需要是重命名后

// 主要是将回调函数返回修改了下。原本是直接抛出异常