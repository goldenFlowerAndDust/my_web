const express = require("express");
const router = express.Router();
const ManagerModel = require("../../model/managerModel");
const {md5, getUnix} = require("../../model/tools");

router.get("/", async (req, res) => {

    //获取管理员数据
    let result = await ManagerModel.find({})

    res.render("admin/manager/index.html", {
        list: result
    })
})

router.get("/add", (req, res) => {

    res.render("admin/manager/add.html")
})
/**
 * 添加管理员
 */
router.post("/doAdd", async (req, res) => {
        // 代码实现
        const body = req.body
        // 先获取信息：username，password，rpassword,email,mobile
        const pick = (obj, keys) => {
            return Object.fromEntries(keys.map(k => [k, obj[k]]))
        }

        const users = pick(body, ['username', 'password', 'rpassword', 'email', 'mobile'])

        const messages = await {
            'username': ['用户名不能为空'],
            'password': ['密码不能为空'],
            'mobile': ['电话不能为空'],
            'email': ['邮件不能为空'],
            'rpassword': ['确认密码不能为空', '密码与确认密码不一致'],
        }

        for (const [head, value] of Object.entries(users)) {
            if (!value) {
                res.render('admin/public/error', {message: messages[head][0], redirectUrl: '/admin/manager/add'})
                return
            }
        }

        if (users.password.length < 6 || users.rpassword.length < 6) {
            res.render('admin/public/error', {message: '密码需要大于六位数', redirectUrl: '/admin/manager/add'})
            return
        }

        if (users.password !== users.rpassword) {
            res.render('admin/public/error', {message: messages.rpassword[1], redirectUrl: '/admin/manager/add'})
            return
        }

        // 开始查找user是否已经在数据库
        const exists = await ManagerModel.findOne({username: users.username})
        if (exists) {
            res.render('admin/public/error', {message: '当前用户已经存在，请重新添加', redirectUrl: '/admin/manager/add'})
            return
        }

        const result = await new ManagerModel({
            username: users.username,
            mobile: users.mobile,
            email: users.email,
            password: md5(users.password),
            add_time: getUnix(),
            status: body.status,
        })

        await result.save()
        res.redirect('/admin/manager')
    }
)


router.get("/edit", async (req, res) => {

    //获取要修改数据的id
    var id = req.query.id;
    var result = await ManagerModel.find({"_id": id});
    console.log(result);
    if (result.length > 0) {
        res.render("admin/manager/edit.html", {
            list: result[0]
        })
    } else {
        res.redirect("/admin/manager")
    }

})


router.post("/doEdit", async (req, res) => {

    var id = req.body.id;
    var password = req.body.password;
    var rpassword = req.body.rpassword;
    var email = req.body.email;
    var mobile = req.body.mobile;
    var status = req.body.status;

    if (password.length > 0) { //修改密码
        if (password.length < 6) {
            res.render('admin/public/error', {
                message: '密码长度不能小于6位',
                redirectUrl: '/admin/manager/edit?id=' + id
            })
            return;
        }
        if (password !== rpassword) {
            res.render('admin/public/error', {
                message: "密码和确认密码不一致",
                redirectUrl: '/admin/manager/edit?id=' + id
            })
            return;
        }
        await ManagerModel.updateOne({"_id": id}, {
            "email": email,
            "mobile": mobile,
            "password": md5(password),
            "status": status
        })

    } else {  //不修改密码，只修改其他信息

        await ManagerModel.updateOne({"_id": id}, {
            "email": email,
            "mobile": mobile,
            "status": status
        })
    }
    res.redirect("/admin/manager")

})

router.get("/delete", async (req, res) => {
    var id = req.query.id;
    var result = await ManagerModel.deleteOne({"_id": id});
    console.log(result)
    res.render('admin/public/success.html', {
        message: "删除数据成功",
        redirectUrl: '/admin/manager/'
    })
})

module.exports = router