// mysql第三方模块必须先安装
var mysql = require('mysql'); //引入 mysql 模块
//创建数据库连接对象
var conn = mysql.createConnection({ 
	 host : 'localhost', 
	 user : 'root', 
	 password : '', // 注意根据环境配置修改密码
	 database : 'DuDaInfo' 
}); 
//建立数据库连接
conn.connect(function(err){ 
	 if(err){ 
	 console.error('数据库连接失败！ ' + err.message); 
	 return; 
	 } 
}); 
//把创建的 conn 对象暴露出去，以供其他文件调用
module.exports.conn = conn;