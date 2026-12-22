# 最简单的商品管理后台

新手版：后端就 4 个 js 文件，前端就 1 个 html 文件，代码从上往下读即可。

## 三步运行

```bash
cd simple-shop-admin
npm install
node server.js
```

浏览器打开：<http://localhost:3000>

账号：`admin`　密码：`123456`

> 前提：MongoDB 已启动，地址是 `mongodb://127.0.0.1:27017`。
> 如果想改地址或端口，打开 `server.js` 顶部和 `seed.js` 顶部的 `MONGO_URI` 改一下。

## 数据怎么来的

- `node server.js` 启动时，如果数据库是空的，会**自动写入 20 条商品**（带图片），不用你手动导数据。
- 想清空重来，执行 `node seed.js`，会重新写入 20 条。
- 数据库名：`simple-shop`，集合名：`products`（mongoose 自动加的 s）。

## 文件说明

| 文件 | 作用 |
| --- | --- |
| `server.js` | 后端全部内容：连接数据库、登录、路由、图片上传 |
| `models.js` | 商品数据结构 |
| `seed.js` | 20 条演示商品，自动生成图片 |
| `public/index.html` | 登录页 + 后台页（同一个页面，前端全部内容） |

## 功能

登录 / 退出、session + cookie 保持登录、商品增删改查、上架下架切换、搜索、分页（每页 8 条）、图片上传、统计卡片。

## 三层路由

```
/api              第一层  server.js 里的 apiRouter
/api/auth         第二层  登录、退出、查看登录状态
/api/admin        第二层  后台接口（需要登录）
/api/admin/products 第三层  商品增删改查、上下架
```

前端全部用 `async / await + fetch` 调这些接口。
