// 这个阶段，并没有什么新的知识，主要是排错

// 先导入工具函数，理解：回调函数的逻辑

// 首先我是mjs采用的是ESM的写法，导入使用的是：import 命名 from '地址/模块'，考试或许是：Cjs的写法，导入是：const/let/var 命名 = require('模块/其他')，切记不要写错了

// 关于地址，以本目录为主，../——向上一级、./——>当前目录。

// 导入工具函数

import {promise_exists} from '../../../../自建工具箱/judged_path.mjs' // 可见，自建工具箱与 使用http模块连接是同一个兄弟，而当前文件再它内部，需要往上找

// 以上就工具函数导入了。该工具主要是用于判断文件是否存在。只是在原本的方法做了修改，因为是promise，fs.access 成功时 resolve 的是 undefined，失败时直接 reject 抛异常；，
// 后续不好判断，先返回的Boolean类型，后续好判断

// 导入path模块
import path from 'node:path'

// 导入fs模块
import fs from 'node:fs/promises'

// 获取当前文件目录
const path_dir = path.join(import.meta.dirname)

// 通过工具函数，判断文件是否存在
const bool = await promise_exists(path.join(path_dir, '结算四')) // 文件很明显不存在
// 如果这里不写 await，拿到的才会是 Promise 对象，放进 if 会恒真
// 第一个错误就出来了，返回的是一个promise对象，因为没有await。——当前已经修复，留作提示
console.log(bool)

const bool2 = await promise_exists(path.join(path_dir, '阶段四.mjs')) // 文件很明显存在——注意文件名要写全
console.log(bool2)

// 所以返回的是布尔值，就好判断了。相反如果是：普通的promise。
{
   try {
       const bool2 = await fs.access(path.join(path_dir, '阶段四.mjs'), fs.constants.F_OK)
       const bool = await fs.access(path.join(path_dir, '结算四'), fs.constants.F_OK)
       console.log(bool, bool2)
   } catch (e) {
       console.log(`文件路径不存在：${e.path}`)
   }
    // 很明显，bool 抛出异常了，而不是返回布尔值，并且：通过IDE，也能看到，就算文件存在，返回的也是：void，到目前，关于fs.access()方法解释清楚了。
    // F_OK只是其中一个查找方式
    // Promise 的 fulfilled / rejected 由检查结果决定，F_OK 只是检查模式
}

//阶段四：没有加入什么知识点，主要是理解原理。什么是promise、有几种状态，为什么promise没有err属性而是直接报错、怎么重新指向promise方法回调返回值以及什么时候能重新指向（是确定的有意的结果，还是确定没有意义的结果[以及]不确定且没有意义的结果）
// 以及 使用promise没有await结果的不同状态
// 和作用域与声明特性的区别——具体请看：阶段四.mjs。
// 那么第四阶段收尾