import fs from 'node:fs/promises'

async function exists(filePath){
    return fs.access(filePath,fs.constants.F_OK).then(()=>true,()=>false)
}

export {exists as promise_exists}