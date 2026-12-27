import fs from 'node:fs/promises'

async function exists(filePath){
    return fs.access(filePath,fs.constants.F_OK).then(()=>true,()=>false)
}

export {exists as promise_exists}

// 主要是将回调函数返回修改了下。原本是直接抛出异常