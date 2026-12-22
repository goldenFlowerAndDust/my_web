const express = require("express");
var router = express.Router()

//引入模块
const main = require("./admin/main")
const user = require("./admin/user")
const login = require("./admin/login")
const nav = require("./admin/nav")
const manager = require("./admin/manager")



//挂载路由
router.use("/",main)
router.use("/user",user)
router.use("/login",login)
router.use("/nav",nav)
router.use("/manager",manager)
 
module.exports = router