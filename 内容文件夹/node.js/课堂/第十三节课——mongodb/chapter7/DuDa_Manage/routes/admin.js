var express = require('express');
var router = express.Router();
var db = require('../db.js');
var md5 = require('md5-node');
var multiparty = require('multiparty');  // 事先已安装

/* GET home page. */
router.get('/login', function(req, res, next) {
  res.render('login');
});

//提交登录信息
router.post('/doLogin', function(req, res, next) {
  const userName = req.body.username;
  const pass = md5(req.body.password);
  var sql = "select * from admin where user_name=? and password=?";
  var sqlParam =[userName,pass];
  db.conn.query(sql,sqlParam,function(err,result){
  	if(err){
			console.log(err);
			return;
	}
  	if(result && result.length>0){ // 账号合法，在admin表中存在
  		req.session.userInfo = result[0]; // 合法账号信息存入session，是否登录标识
  		req.app.locals['userInfo']=req.session.userInfo.user_name;
  		res.redirect('/admin/product'); // 进入后台首页  		
  	}else{ // 账号不合法
  		res.send("<script>alert('登录失败');location.href='/admin/login';</script>");
  	}
  });
});

// 退出登录
router.get('/logout', function(req, res, next) {
  req.session.destroy(function(err){
  	if(err){
			console.log(err);
			return;
	}
  	res.redirect('/admin/login');
  })
});


// 定义登录验证中间件
function authenLogin(req,res,next){
	if(req.session.userInfo){ // 有登录成功
		next();  // 执行下一个中间件
	}else{ // 未登录
		res.redirect('/admin/login');
	}
}

// 后台首页
router.get('/product', authenLogin, function(req, res, next) {
	// 分页显示商品，5要素
	// 1. 记录总数
	var sumSQL = "select count(*) as recordCount from product";
	db.conn.query(sumSQL,function(err,result){
		console.log(result);
		var recordCount = result[0].recordCount;
		// 2. 每页显示条数
		var pageSize=3;
		// 3. 页码个数
		var pageCount=Math.ceil(recordCount/pageSize);
		// 4. 当前页码
		var page=req.query.page || 1; // 取地址栏参数page，没有则默认为1
		var start=(page-1)*pageSize;
		// 5.分页查询语句
		var strSQL="select * from product order by id desc limit " + start +", " + pageSize;
		db.conn.query(strSQL,function(err,result){
			res.render('product/index',{list:result, yemashu:pageCount, page:page});
		})
	});
	
});


// 添加商品
router.get('/add',authenLogin, function(req, res, next) {
		res.render('product/productadd');
});

// 提交商品信息
router.post('/doAdd',authenLogin, function(req, res, next) {
		const form=new multiparty.Form();
		form.uploadDir="public/upload";
		form.parse(req,function(err,fields,files){
			const title=fields.title[0];
			const cat_id=fields.cat_id[0];
			const price=fields.price[0];
			const keywords=fields.keywords[0];
			const description=fields.description[0];
			const add_time=new Date();
			// 处理图片
			const pic=files.pic[0].path.substr(7);  // 去掉控件自带的前缀/public
			console.log(pic);
			var sql="insert into product (name,cat_id,price,image,keywords,add_time,content) values(?,?,?,?,?,?,?)";
			var sqlParam=[title,cat_id,price,pic,keywords,add_time,description];
			db.conn.query(sql,sqlParam,function(err,result){
				if(err){
					console.log(err);
					return;
				}
				res.redirect('/admin/product');
			});
		})
});

// 商品搜索
router.get('/search',authenLogin, function(req, res, next) {
	var key=req.query.key; // key为搜索框name值
	var strSQL="select * from product where name like ? order by id desc";
	var sqlParam=['%'+key+'%'];
	db.conn.query(strSQL,sqlParam,function(err,result){
		if(err){
					console.log(err);
					return;
		}
		res.render('product/index',{list:result, page:-1,yemashu:-1});
	});
});

// 商品修改
router.get('/edit', authenLogin,function(req, res, next) {
	const id=req.query.id;  //获取地址栏参数id
	var sql="select * from product where id=?";
	var sqlParam=[id];
	db.conn.query(sql,sqlParam,function(err,result){
		if(err){
					console.log(err);
					return;
		}
		res.render("product/productedit",{item:result[0]});
	});
});

// 商品修改提交
router.post('/doEdit',authenLogin, function(req, res, next) {
   const form=new multiparty.Form();
   form.uploadDir="public/upload";
   form.parse(req,function(err,fields,files){
   	const id=fields._id[0];
   	const title=fields.title[0];
   	const cat_id=fields.cat_id[0];
   	const price=fields.price[0];
   	const keywords=fields.keywords[0];
   	const description=fields.description[0];
   	// 获取图片
   	const originalFilename=files.pic[0].originalFilename;
   	console.log(originalFilename);
	// 上传图片要去掉public/，以保证和其他商品图片路径同级
    // public\\upload\\4HILqP1NYGMRlnt7plWLiB9T.jpg
   	const pic=files.pic[0].path.substr(7); // 去掉上传自带的/public
   	
             // 将商品新信息更新到表中
       var uploadPic=files.pic[0].originalFilename; // 判读用户是否上传图片的标志
       if(uploadPic.length>0){  // 用户上传了图片             
            var picture=files.pic[0].path.substr(7);   // upload\\4HILqP1NYGMRlnt7plWLiB9T.jpg
            var sql="update product set cat_id=?,name=?,price=?,content=?,image=?,keywords=? where id=?";
            var sqlParam=[cat_id,title,price,description,pic,keywords,id];
       }else{ // 用户没有修改图片
            var sql="update product set cat_id=?,name=?,price=?,content=?,keywords=? where id=?";
            var sqlParam=[cat_id,title,price,description,keywords,id];
       }

       db.conn.query(sql,sqlParam,function(err,result){
         if(err){
            console.log(err);
            return;
         }
         console.log(result);
         //res.send('商品修改成功！');
         res.redirect('/admin/product');
      }); 
   });
});

// 商品删除
router.get('/delete',authenLogin, function(req, res, next) {
	 var id=req.query.id;
	 var sql="delete from product where id=?";
	 var sqlParam=[id];
	 db.conn.query(sql,sqlParam,function(err,result){
	 	 if(err){
					console.log(err);
					return;
		 }
	 	 res.redirect('/admin/product'); // 重新进入列表首页，刷新页面效果
	 });
});
module.exports = router;
