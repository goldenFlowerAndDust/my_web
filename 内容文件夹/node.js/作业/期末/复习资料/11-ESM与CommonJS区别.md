# 11-ESM 与 CommonJS 区别

> 这份笔记回答一个问题：我平时练的 `.mjs`（ESM），学校考试用 CJS，会不会出大乱子？
> 结论先说：**不会**。两者只是「模块的进出口」写法不同，服务器怎么干活完全一样。

---

## 一、先吃定心丸：哪些东西完全一样？

你前面手动实操练出来的本事，**换到 CJS 一个字都不用改**：

| 你练过的东西 | ESM 里 | CJS 里 |
|---|---|---|
| 创建服务器 | `http.createServer()` | `http.createServer()` |
| 监听请求 | `server.on('request', async (req, res) => {})` | 一模一样 |
| 读请求路径 / 方法 | `req.url`、`req.method` | 一模一样 |
| 查路由表、决定响应 | `Routing[url]`、`if (!fileName)` | 一模一样 |
| 写响应头与结束响应 | `res.writeHead(302, { Location })`、`res.end()` | 一模一样 |
| 读文件 | `await fs.readFile(path, 'utf-8')` | 一模一样 |
| 拼路径 | `path.join(ROOT, fileName)` | 一模一样 |
| Promise / async / await | `.then(() => true, () => false)` | 一模一样 |
| 重定向两步走 | `302 + Location` → 浏览器自动发第二次请求 | 一模一样 |
| 自建工具箱拆分 | 导入导出那两行不同，其余全同 | 同 |

**一句话**：路由、响应头、状态码、302、Promise、异步、错误处理，这些才是 Node.js 的真功夫，而且它们与模块规范无关。你练的是真功夫，不是某个语法外壳。

---

## 二、真正不同的只有 4 处

| 项目 | ESM（你现在写的 `.mjs`） | CommonJS（学校常用的 `.js`） |
|---|---|---|
| **引入模块** | `import http from 'node:http'` | `const http = require('node:http')` |
| **导出模块** | `export { promise_exists }` / `export default fn` | `module.exports = { promise_exists }` / `module.exports = fn` |
| **当前目录** | `import.meta.dirname`、`import.meta.filename` | `__dirname`、`__filename` |
| **默认后缀** | `.mjs` 一定是 ESM；`.js` 要看 `package.json` 有没有 `"type": "module"` | `.js` 默认是 CJS；`.cjs` 一定是 CJS |

### 为什么 ESM 更舒服（你的感觉是对的）

- `import` 是**声明式**的，一眼看清依赖，还能直接解构：`import { readFile } from 'node:fs/promises'`
- 导出用 `export` 关键字，不用记 `exports` 和 `module.exports` 两个名字
- 现代 Node.js 官方主推方向，`import.meta.dirname` 也比 `__dirname` 更像正常的属性访问
-  npm 上很多新包本身就是 ESM 优先

所以**继续用 `.mjs` 练，完全没问题**，不用为了迎合学校把学习路线退回去。

---

## 三、同一份最小服务器，两种写法对照

### ESM 版（`.mjs`）

```js
import http from 'node:http'
import path from 'node:path'
import { readFile } from 'node:fs/promises'

const ROOT = path.join(import.meta.dirname, 'pages')

http.createServer(async (req, res) => {
  const fileName = req.url === '/' ? 'index.html' : 'about.html'
  try {
    const txt = await readFile(path.join(ROOT, fileName), 'utf-8')
    res.writeHead(200, { 'Content-Type': 'text/html;charset=utf-8' })
    res.end(txt)
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/html;charset=utf-8' })
    res.end('<h1>404</h1>')
  }
}).listen(3500, () => console.log('running'))
```

### CJS 版（`.js`）

```js
const http = require('node:http')
const path = require('node:path')
const { readFile } = require('node:fs/promises')

const ROOT = path.join(__dirname, 'pages')

http.createServer(async (req, res) => {
  const fileName = req.url === '/' ? 'index.html' : 'about.html'
  try {
    const txt = await readFile(path.join(ROOT, fileName), 'utf-8')
    res.writeHead(200, { 'Content-Type': 'text/html;charset=utf-8' })
    res.end(txt)
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/html;charset=utf-8' })
    res.end('<h1>404</h1>')
  }
}).listen(3500, () => console.log('running'))
```

**逐行比一下**：除了开头 3 行和 `ROOT` 那一行的 `__dirname`，中间一行都没变。这就是全部差距。

---

## 四、考场上真正会翻车的 3 个坑

注意：翻车原因几乎都不是「不会写 CJS」，而是**交付格式没对上**。

### 坑 1：在老师给的 `.js` 模板里写 `import`

```js
import http from 'node:http'   // SyntaxError: Cannot use import statement outside a module
```

老师给的起步文件是 `.js`，且项目里没有 `"type": "module"` 时，`.js` 就是 CJS，写 `import` 直接语法错误。
**做法**：拿到模板先看它是 `require` 还是 `import`，跟着它写。

### 坑 2：私自把文件名改成 `.mjs`

判卷或自动测试常常按固定命令跑，比如 `node app.js`。你把 `app.js` 改成 `app.mjs`，命令直接找不到文件，一分都拿不到。
**做法**：题目指定什么文件名就交什么文件名，不要自作主张改后缀。

### 坑 3：`package.json` 的 `"type": "module"` 会改变 `.js` 的身份

- 有 `"type": "module"`：`.js` 变成 ESM，这时写 `require` 反而报 `ReferenceError: require is not defined`
- 没有它：`.js` 是 CJS，`.mjs` 仍然是 ESM（`.mjs` 不受这个字段影响）

另外补充一个版本细节：`import.meta.dirname` 需要 **Node 20.11+**。如果机房 Node 版本更老，ESM 下取当前目录要写 `path.dirname(fileURLToPath(import.meta.url))`；而 `__dirname` 在 CJS 里任何版本都有。

---

## 五、常见报错速查

| 报错 | 原因 | 怎么改 |
|---|---|---|
| `SyntaxError: Cannot use import statement outside a module` | 在 CJS 的 `.js` 里写了 `import` | 换成 `require`，或确认文件是 `.mjs` |
| `ReferenceError: require is not defined` | 在 ESM 里写了 `require` | 换成 `import` |
| `ReferenceError: __dirname is not defined` | 在 ESM 里用了 `__dirname` | 换成 `import.meta.dirname`（Node 20.11+） |
| `SyntaxError: Unexpected token 'export'` | 在 CJS 里写了 `export` | 换成 `module.exports = ...` |
| `ReferenceError: module is not defined` | 在 ESM 里写了 `module.exports` | 换成 `export` |
| `Cannot find module './xxx.mjs'` | ESM 相对路径必须带后缀 | 引入本地文件时写全 `.mjs`；CJS 可省略 |

---

## 六、考前 30 分钟「翻译练习」（不用改学习路线）

不用现在切去写 CJS，等第四阶段收尾后做一次就够：

1. 把自己已经跑通的 `阶段三-代码.mjs` **复制**一份，改名为 `阶段三-代码.cjs`（不要动原文件）
2. 自己动手改 4 处：
   - `import ... from` → `const ... = require(...)`
   - 自建工具箱 `export` → `module.exports`
   - `import.meta.dirname` → `__dirname`
   - 相对路径里的 `.mjs` 后缀可省（`.cjs` / `.js` 里省略也没关系）
3. 跑一遍，验证 `/`、`/about`、`/go-about`、`/notexist` 的结果和原来完全一致
4. 顺手确认：路由表、302、`writeHead`、`res.end` + `return` 这些逻辑**一行没改**

做完这一次，你就有了「双语切换」的肌肉记忆：考场上给 CJS 模板就照 CJS 写，自己练习就用最喜欢的 ESM，两边都不慌。

---

## 七、一句话总结

> **ESM 和 CJS 是「模块的进出口」不同，不是「服务器怎么干活」不同。**
> 平时继续用更舒服的 `.mjs` 练真功夫，考前花半小时记住这 4 处对照，考试按题目给的模板交就行。
